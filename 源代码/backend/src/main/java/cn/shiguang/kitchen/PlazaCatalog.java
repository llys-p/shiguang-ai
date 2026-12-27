package cn.shiguang.kitchen;

import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static cn.shiguang.kitchen.Models.*;

/**
 * 美食广场服务：只读取项目已验证的菜谱目录，不做身体数据分析，也不生成 AI 对话。
 * 分类、专题与搜索全部基于 recipe / recipe_tool / recipe_knowledge / recipe_flavor_option 的真实字段。
 */
@Component
class PlazaCatalog {
    record Card(int id, String title, int minutes, String intro, String kind, String kindLabel,
                List<String> keywords, List<String> flavors, List<String> tools,
                List<String> ingredients, int steps) {}
    record Topic(String slug, String title, String intro, int count) {}
    record Group(String key, String label, int count) {}
    record Home(List<Card> todayPicks, List<Topic> topics, List<Group> quickGroups,
                List<Card> guesses, List<Card> latest, int total) {}
    record Page(List<Card> items, int total, int page, int size) {}

    private static final Map<String, String> KIND_LABELS = new LinkedHashMap<>();
    static {
        KIND_LABELS.put("STIR_FRY", "炒");
        KIND_LABELS.put("STEAM", "蒸");
        KIND_LABELS.put("BOIL", "煮");
        KIND_LABELS.put("BRAISE", "焖炖");
        KIND_LABELS.put("SOUP", "汤品");
        KIND_LABELS.put("RICE", "主食·饭");
        KIND_LABELS.put("NOODLE", "主食·面");
        KIND_LABELS.put("PORRIDGE", "粥");
    }

    private final MenuMapper db;
    private final RecipeKnowledgeBase knowledge;
    private final JdbcTemplate jdbc;

    PlazaCatalog(MenuMapper db, JdbcTemplate jdbc) {
        this.db = db;
        this.knowledge = new RecipeKnowledgeBase(db);
        this.jdbc = jdbc;
    }

    /** 一次请求内复用的只读索引，避免为每张卡片重复查询。 */
    record Snapshot(List<Card> cards, Map<Integer, Card> byId, Map<Integer, List<RecipeLine>> linesByRecipe) {}

    Snapshot snapshot() {
        RecipeKnowledgeBase.Index index = knowledge.index();
        List<Dish> dishes = db.dishes();
        List<Integer> ids = dishes.stream().map(Dish::id).toList();
        Map<Integer, List<RecipeLine>> linesByRecipe = new HashMap<>();
        for (MenuMapper.RecipeLineRow row : ids.isEmpty() ? List.<MenuMapper.RecipeLineRow>of() : db.recipeLinesBatch(ids, 1))
            linesByRecipe.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>())
                    .add(new RecipeLine(row.id(), row.name(), row.grams(), row.role()));
        Map<Integer, List<Label>> toolsByRecipe = new HashMap<>();
        for (MenuMapper.ToolRow row : ids.isEmpty() ? List.<MenuMapper.ToolRow>of() : db.requiredToolsBatch(ids))
            toolsByRecipe.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>())
                    .add(new Label(row.id(), row.name()));
        Map<Integer, List<String>> stepsByRecipe = new HashMap<>();
        for (MenuMapper.StepRow row : ids.isEmpty() ? List.<MenuMapper.StepRow>of() : db.stepsBatch(ids))
            stepsByRecipe.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>()).add(row.instruction());
        List<Card> cards = new ArrayList<>();
        for (Dish dish : dishes) {
            RecipeKnowledgeBase.Entry entry = index.entries().get(dish.id());
            List<RecipeLine> lines = linesByRecipe.getOrDefault(dish.id(), List.of());
            List<String> ingredients = lines.stream()
                    .filter(line -> line.role() == IngredientRole.CORE || line.role() == IngredientRole.SUPPORT)
                    .map(RecipeLine::name).limit(4).toList();
            List<String> flavors = index.flavors().getOrDefault(dish.id(), Set.of()).stream().sorted().toList();
            cards.add(new Card(dish.id(), dish.title(), dish.minutes(), dish.intro(),
                    entry == null ? "" : entry.kind(),
                    kindLabel(entry == null ? "" : entry.kind()),
                    entry == null ? List.of() : Arrays.stream(entry.keywords().split(","))
                            .map(String::strip).filter(s -> !s.isBlank()).toList(),
                    flavors,
                    toolsByRecipe.getOrDefault(dish.id(), List.of()).stream().map(Label::name).toList(),
                    ingredients,
                    stepsByRecipe.getOrDefault(dish.id(), List.of()).size()));
        }
        Map<Integer, Card> byId = new LinkedHashMap<>();
        for (Card card : cards) byId.put(card.id(), card);
        return new Snapshot(cards, byId, linesByRecipe);
    }

    List<Topic> topics(Snapshot snapshot) {
        List<Topic> topics = new ArrayList<>();
        for (var row : jdbc.queryForList("SELECT slug, title, intro FROM plaza_topic ORDER BY position_no")) {
            String slug = String.valueOf(row.get("slug"));
            int count = filter(snapshot.cards(), null, null, null, null, null, slug, false).size();
            if (count == 0) continue;
            topics.add(new Topic(slug, String.valueOf(row.get("title")), String.valueOf(row.get("intro")), count));
        }
        return topics;
    }

    List<Group> quickGroups(Snapshot snapshot) {
        List<Group> groups = new ArrayList<>();
        groups.add(new Group("quick", "快手菜", filter(snapshot.cards(), null, null, null, 15, null, null, false).size()));
        groups.add(new Group("stir_fry", "家常炒菜", filter(snapshot.cards(), null, "STIR_FRY", null, null, null, null, false).size()));
        groups.add(new Group("soup", "汤品", filter(snapshot.cards(), null, "SOUP", null, null, null, null, false).size()));
        groups.add(new Group("steam", "蒸菜", filter(snapshot.cards(), null, "STEAM", null, null, null, null, false).size()));
        groups.add(new Group("rice", "米饭", filter(snapshot.cards(), null, "RICE", null, null, null, null, false).size()));
        groups.add(new Group("noodle", "面条", filter(snapshot.cards(), null, "NOODLE", null, null, null, null, false).size()));
        groups.add(new Group("porridge", "粥", filter(snapshot.cards(), null, "PORRIDGE", null, null, null, null, false).size()));
        groups.add(new Group("protein", "含蛋白质主料", filter(snapshot.cards(), null, null, null, null, null, "high-protein", false).size()));
        return groups.stream().filter(group -> group.count() > 0).toList();
    }

    /** 今日推荐按日期轮换，保证同一天稳定，不做随机洗牌。 */
    List<Card> todayPicks(Snapshot snapshot) {
        List<Card> pool = snapshot.cards().stream()
                .filter(card -> !card.ingredients().isEmpty())
                .sorted(Comparator.comparingInt(Card::id))
                .toList();
        if (pool.isEmpty()) return List.of();
        int offset = Math.floorMod(LocalDate.now().getDayOfYear(), pool.size());
        List<Card> picks = new ArrayList<>();
        for (int i = 0; i < Math.min(3, pool.size()); i++) picks.add(pool.get((offset + i) % pool.size()));
        return picks;
    }

    /**
     * 猜你喜欢：只使用用户自己的收藏、最近浏览与菜谱反馈，做同食材、同口味、同做法、同厨具的相似度排序。
     * 明确不喜欢的菜直接排除，与不喜欢菜高度相似的也会被压下去；没有任何信号时回退为“新手友好 + 快手”。
     */
    List<Card> guesses(Snapshot snapshot, Set<Integer> favorites, Set<Integer> recent,
                       Set<Integer> liked, Set<Integer> disliked, int limit) {
        Set<Integer> exclude = new HashSet<>(favorites);
        exclude.addAll(recent);
        exclude.addAll(disliked);
        Map<Integer, Integer> similarity = new HashMap<>();
        for (Integer id : favorites) {
            Card card = snapshot.byId().get(id);
            if (card == null) continue;
            addSimilarity(snapshot, card, similarity, 3);
        }
        for (Integer id : recent) {
            Card card = snapshot.byId().get(id);
            if (card == null) continue;
            addSimilarity(snapshot, card, similarity, 1);
        }
        for (Integer id : liked) {
            Card card = snapshot.byId().get(id);
            if (card == null) continue;
            addSimilarity(snapshot, card, similarity, 2);
        }
        for (Integer id : disliked) {
            Card card = snapshot.byId().get(id);
            if (card == null) continue;
            addSimilarity(snapshot, card, similarity, -3);
        }
        List<Card> result = new ArrayList<>();
        if (!similarity.isEmpty()) {
            result.addAll(similarity.entrySet().stream()
                    .filter(e -> e.getValue() > 0 && !exclude.contains(e.getKey()))
                    .sorted(Map.Entry.<Integer, Integer>comparingByValue().reversed()
                            .thenComparingInt(Map.Entry::getKey))
                    .limit(limit)
                    .map(e -> snapshot.byId().get(e.getKey()))
                    .filter(Objects::nonNull)
                    .toList());
        }
        if (result.size() < limit) {
            Set<Integer> taken = new HashSet<>(exclude);
            result.forEach(card -> taken.add(card.id()));
            snapshot.cards().stream()
                    .filter(card -> !taken.contains(card.id()))
                    .sorted(Comparator.comparingInt((Card card) -> card.steps() <= 4 ? 0 : 1)
                            .thenComparingInt(Card::minutes)
                            .thenComparingInt(Card::id))
                    .limit(limit - result.size())
                    .forEach(result::add);
        }
        return result;
    }

    private void addSimilarity(Snapshot snapshot, Card source, Map<Integer, Integer> scores, int weight) {
        for (Card other : snapshot.cards()) {
            if (other.id() == source.id()) continue;
            int score = 0;
            for (String ingredient : source.ingredients())
                if (other.ingredients().contains(ingredient)) score += 2 * weight;
            for (String flavor : source.flavors())
                if (other.flavors().contains(flavor)) score += weight;
            if (!other.kind().isEmpty() && other.kind().equals(source.kind())) score += weight;
            if (other.tools().equals(source.tools())) score += weight;
            if (score != 0) scores.merge(other.id(), score, Integer::sum);
        }
    }

    List<Card> filter(List<Card> cards, String query, String kind, String flavor,
                      Integer maxMinutes, Integer toolId, String topic, boolean beginnerOnly) {
        String q = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        Map<Integer, String> toolNames = toolId == null ? Map.of() : db.tools().stream()
                .collect(java.util.stream.Collectors.toMap(Label::id, Label::name));
        return cards.stream().filter(card -> {
            if (maxMinutes != null && card.minutes() > maxMinutes) return false;
            if (kind != null && !kind.isBlank() && !card.kind().equalsIgnoreCase(kind)) return false;
            if (flavor != null && !flavor.isBlank()
                    && card.flavors().stream().noneMatch(fl -> fl.equalsIgnoreCase(flavor))) return false;
            if (toolId != null) {
                String tool = toolNames.get(toolId);
                if (tool == null || !card.tools().contains(tool)) return false;
            }
            if (q.isEmpty()) {
                // 无关键词时，专题只按规则命中。
            } else {
                String haystack = (card.title() + " " + card.intro() + " " + String.join(" ", card.ingredients())
                        + " " + String.join(" ", card.keywords())).toLowerCase(Locale.ROOT);
                if (!haystack.contains(q)) return false;
            }
            if (topic != null && !topicMatches(topic, card)) return false;
            return !beginnerOnly || card.steps() <= 4;
        }).toList();
    }

    boolean topicMatches(String slug, Card card) {
        return switch (slug) {
            case "quick-10" -> card.minutes() <= 15;
            case "beginner" -> card.steps() <= 4;
            case "soup-season" -> "SOUP".equals(card.kind());
            case "one-pot" -> card.tools().size() <= 1 && !card.tools().isEmpty();
            case "high-protein" -> card.ingredients().stream()
                    .anyMatch(name -> name.matches(".*(鸡蛋|鸡|肉|鱼|虾|豆腐|豆干|腊肠|花生).*"));
            default -> false;
        };
    }

    static String kindLabel(String kind) {
        return KIND_LABELS.getOrDefault(kind, "家常");
    }
}
