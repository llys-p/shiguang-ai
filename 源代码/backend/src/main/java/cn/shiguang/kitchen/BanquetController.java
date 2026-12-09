package cn.shiguang.kitchen;

import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static cn.shiguang.kitchen.Models.*;

/**
 * 多人聚餐菜单：按人数、场景、忌口与厨具，从同一套菜谱库组合出凉菜/热菜/汤/主食，
 * 并把整桌食材按「每人份 × 人数」合并成一份采购汇总（同一食材只算一次）。
 * 组合规则是确定性的，不调用大模型，也不生成营养或费用估算。
 */
@RestController
@RequestMapping("/api")
class BanquetController {
    private final MenuMapper db;
    private final RecipeKnowledgeBase knowledge;

    BanquetController(MenuMapper db) {
        this.db = db;
        this.knowledge = new RecipeKnowledgeBase(db);
    }

    record Request(@Min(2) @Max(30) int servings,
                   @Pattern(regexp = "family|friends|festival") String scene,
                   boolean elders, boolean kids,
                   @Size(max = 100) Set<@Positive Integer> avoid,
                   @Size(max = 50) Set<@Positive Integer> tools,
                   @Min(1) @Max(240) Integer maxMinutes) {
        Set<Integer> safeAvoid() { return avoid == null ? Set.of() : avoid; }
        Set<Integer> safeTools() { return tools == null ? Set.of() : tools; }
    }

    record Item(int id, String title, int minutes, String kindLabel, String role,
                String reason, List<String> tools, List<Line> ingredients, List<Alt> alternatives) {}
    record Alt(int id, String title) {}
    record Group(String key, String label, List<Item> items) {}
    record ShoppingLine(int ingredientId, String name, int grams, List<String> usedBy) {}
    record Result(int servings, List<Group> groups, List<ShoppingLine> shopping,
                  List<String> notes, String source, int totalDishes) {}

    @PostMapping("/banquet")
    Result compose(@Valid @RequestBody Request request) {
        RecipeKnowledgeBase.Index index = knowledge.index();
        List<Dish> catalog = db.dishes();
        if (catalog.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱库为空");

        List<Candidate> eligible = new ArrayList<>();
        for (Dish dish : catalog) {
            RecipeKnowledgeBase.Entry entry = index.entries().get(dish.id());
            if (entry == null) continue;
            List<RecipeLine> lines = db.recipeLines(dish.id(), 1);
            if (lines.isEmpty()) continue;
            if (lines.stream().anyMatch(line -> request.safeAvoid().contains(line.id()))) continue;
            if (request.maxMinutes() != null && dish.minutes() > request.maxMinutes()) continue;
            List<Label> tools = db.requiredTools(dish.id());
            if (!request.safeTools().isEmpty()
                    && tools.stream().anyMatch(tool -> !request.safeTools().contains(tool.id()))) continue;
            String keywords = String.join(",", Arrays.stream(entry.keywords().split(","))
                    .map(String::strip).toList());
            if (breakfastOnly(dish, keywords)) continue;
            // 辣味按菜谱库关键词判断：口味选项里的“可加辣”只是可选调料，不算这道菜本身是辣的
            boolean spicy = keywords.contains("辣");
            if ((request.elders() || request.kids()) && spicy) continue;
            eligible.add(new Candidate(dish, entry.kind(), keywords, lines, tools.stream().map(Label::name).toList()));
        }
        if (eligible.size() < 4)
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "当前忌口与厨具条件下可用菜谱太少，请放宽条件");

        int people = request.servings();
        int hotCount = people >= 10 ? 7 : people >= 7 ? 6 : people >= 5 ? 5 : 4;
        int coldCount = people >= 8 ? 3 : 2;
        int soupCount = people >= 10 ? 2 : 1;
        int stapleCount = people >= 10 ? 2 : 1;

        List<Candidate> chosen = new ArrayList<>();
        List<Group> groups = new ArrayList<>();
        groups.add(buildGroup("cold", "凉菜", coldCandidates(eligible), coldCount, request, chosen, "先上桌的凉菜"));
        groups.add(buildGroup("hot", "热菜", hotCandidates(eligible), hotCount, request, chosen, ""));
        groups.add(buildGroup("soup", "汤品", byKind(eligible, "SOUP"), soupCount, request, chosen, ""));
        groups.add(buildGroup("staple", "主食", stapleCandidates(eligible), stapleCount, request, chosen, ""));

        List<Group> filled = groups.stream().filter(group -> !group.items().isEmpty()).toList();
        int total = filled.stream().mapToInt(group -> group.items().size()).sum();
        if (total < 4) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "这一桌还凑不齐菜品，请放宽条件");
        return new Result(people, filled, shopping(filled, people), notes(request, people), "RULE_MENU", total);
    }

    private record Candidate(Dish dish, String kind, String keywords, List<RecipeLine> lines, List<String> tools) {}

    /** 早餐类菜品按菜谱库的关键词识别，不放进正餐整桌菜单；只标了「早餐」但能上桌的菜（如蒸水蛋）保留。 */
    private boolean breakfastOnly(Dish dish, String keywords) {
        if (keywords.contains("传统早餐") || keywords.contains("燕麦") || keywords.contains("豆浆")
                || keywords.contains("油条") || keywords.contains("包子") || keywords.contains("米线")) return true;
        return dish.title().contains("早餐");
    }

    private List<Candidate> coldCandidates(List<Candidate> all) {
        return all.stream().filter(c -> c.keywords().contains("凉拌") || c.keywords().contains("拌菜")
                || c.dish().title().contains("凉拌")).toList();
    }

    private List<Candidate> hotCandidates(List<Candidate> all) {
        return all.stream().filter(c -> Set.of("STIR_FRY", "STEAM", "BOIL", "BRAISE").contains(c.kind())).toList();
    }

    private List<Candidate> stapleCandidates(List<Candidate> all) {
        return all.stream().filter(c -> Set.of("RICE", "NOODLE", "PORRIDGE").contains(c.kind())).toList();
    }

    private List<Candidate> byKind(List<Candidate> all, String kind) {
        return all.stream().filter(c -> kind.equals(c.kind())).toList();
    }

    private Group buildGroup(String key, String label, List<Candidate> pool, int count, Request request,
                             List<Candidate> chosen, String role) {
        List<Candidate> ordered = pool.stream()
                .filter(c -> request.servings() >= 6 || c.dish().minutes() <= 45)
                .sorted(Comparator.comparingInt((Candidate c) -> request.elders() && c.kind().equals("STEAM") ? 0
                                : request.elders() && c.kind().equals("BOIL") ? 1 : 2)
                        .thenComparingInt(c -> c.dish().minutes())
                        .thenComparingInt(c -> c.dish().id()))
                .toList();
        List<Item> items = new ArrayList<>();
        for (Candidate candidate : ordered) {
            if (items.size() >= count) break;
            if (chosen.contains(candidate)) continue;
            if (overusedIngredient(candidate, chosen)) continue;
            chosen.add(candidate);
            items.add(item(candidate, pool, request, role, chosen));
        }
        if (items.size() < count) {
            for (Candidate candidate : ordered) {
                if (items.size() >= count) break;
                if (chosen.contains(candidate)) continue;
                chosen.add(candidate);
                items.add(item(candidate, pool, request, role, chosen));
            }
        }
        return new Group(key, label, items);
    }

    /** 同一种主料最多在两三道菜里重复，避免整桌都是同一批食材。 */
    private boolean overusedIngredient(Candidate candidate, List<Candidate> chosen) {
        for (RecipeLine core : candidate.lines()) {
            if (core.role() != IngredientRole.CORE) continue;
            int reused = 0;
            for (Candidate other : chosen)
                if (other.lines().stream().anyMatch(line -> line.id() == core.id() && line.role() == IngredientRole.CORE))
                    reused++;
            if (reused >= 2) return true;
        }
        return false;
    }

    private Item item(Candidate candidate, List<Candidate> pool, Request request, String role, List<Candidate> chosen) {
        // 主料在前、调味在后，卡片上先看到这道菜真正要用什么
        List<Line> lines = db.recipeLines(candidate.dish().id(), request.servings()).stream()
                .sorted(Comparator.comparingInt((RecipeLine line) -> switch (line.role()) {
                    case CORE -> 0;
                    case SUPPORT -> 1;
                    default -> 2;
                }).thenComparingInt(RecipeLine::id))
                .map(line -> new Line(line.id(), line.name(), line.grams()))
                .toList();
        List<Alt> alternatives = pool.stream()
                .filter(other -> other != candidate && !chosen.contains(other))
                .sorted(Comparator.comparingInt((Candidate other) -> other.kind().equals(candidate.kind()) ? 0 : 1)
                        .thenComparingInt(other -> Math.abs(other.dish().minutes() - candidate.dish().minutes()))
                        .thenComparingInt(other -> other.dish().id()))
                .limit(3)
                .map(other -> new Alt(other.dish().id(), other.dish().title()))
                .toList();
        return new Item(candidate.dish().id(), candidate.dish().title(), candidate.dish().minutes(),
                PlazaCatalog.kindLabel(candidate.kind()), role, reason(candidate, request, role),
                candidate.tools(), lines, alternatives);
    }

    private String reason(Candidate candidate, Request request, String role) {
        String base = switch (candidate.kind()) {
            case "STIR_FRY" -> "大火快炒，人多时适合临时加菜";
            case "STEAM" -> "上蒸锅，蒸的时候不用一直看火";
            case "BOIL" -> "一锅煮好，少占一个灶眼";
            case "BRAISE" -> "焖着不用守，可以提前做";
            case "SOUP" -> "热汤上桌，先把汤烧上再做别的";
            case "RICE" -> "一锅饭，放电饭煲就不用管";
            case "NOODLE", "PORRIDGE" -> "主食一锅出，配菜一起吃";
            default -> "整桌配菜";
        };
        StringBuilder text = new StringBuilder(role.isBlank() ? base : role + "；" + base);
        text.append("；").append(candidate.dish().minutes()).append(" 分钟");
        if (!candidate.tools().isEmpty()) text.append("，用").append(String.join("、", candidate.tools()));
        if (request.elders() && ("STEAM".equals(candidate.kind()) || "BOIL".equals(candidate.kind())))
            text.append("，口感偏软，适合老人");
        if (request.kids() && candidate.lines().stream()
                .anyMatch(line -> line.name().matches(".*(鸡蛋|豆腐|南瓜|土豆|玉米|番茄).*")))
            text.append("，含小孩常见的食材");
        return text.length() > 80 ? text.substring(0, 80) : text.toString();
    }

    private List<ShoppingLine> shopping(List<Group> groups, int servings) {
        Map<Integer, int[]> grams = new LinkedHashMap<>();
        Map<Integer, String> names = new LinkedHashMap<>();
        Map<Integer, LinkedHashSet<String>> used = new LinkedHashMap<>();
        for (Group group : groups) {
            for (Item item : group.items()) {
                for (Line line : item.ingredients()) {
                    grams.computeIfAbsent(line.id(), ignored -> new int[1])[0] += line.grams();
                    names.putIfAbsent(line.id(), line.name());
                    used.computeIfAbsent(line.id(), ignored -> new LinkedHashSet<>()).add(item.title());
                }
            }
        }
        return grams.entrySet().stream()
                .sorted(Comparator.comparingInt(e -> -e.getValue()[0]))
                .map(e -> new ShoppingLine(e.getKey(), names.get(e.getKey()), e.getValue()[0],
                        new ArrayList<>(used.get(e.getKey()))))
                .toList();
    }

    private List<String> notes(Request request, int people) {
        List<String> notes = new ArrayList<>();
        notes.add("按 " + people + " 人份放大，用量为每人份 × 人数；不含营养与费用估算。");
        notes.add("同一食材在不同菜里已合并计算，重复的采购量不会叠加。");
        if (request.elders() || request.kids()) notes.add("有老人或小孩在场，已避开辣味菜，优先蒸煮类做法。");
        if (!request.safeTools().isEmpty()) notes.add("只使用当前登记的厨具，缺少的厨具不会出现在菜单里。");
        notes.add("换掉某一道菜不会重算整桌，其余菜品与采购汇总保持稳定。");
        return notes;
    }
}
