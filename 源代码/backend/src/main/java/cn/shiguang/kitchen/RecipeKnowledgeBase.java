package cn.shiguang.kitchen;

import java.util.*;
import static cn.shiguang.kitchen.Models.*;

/** Retrieval over the project's verified recipe data, without generated facts. */
final class RecipeKnowledgeBase {
    record Entry(int recipeId, String kind, String keywords, String sourceRef) {}
    record FlavorTag(int recipeId, String flavor) {}
    record Index(Map<Integer, Entry> entries, Map<Integer, Set<String>> flavors) {}
    record Document(int recipeId, String title, String kind, List<String> keywords,
                    String sourceRef, String intro, List<String> ingredients,
                    List<String> steps, List<String> tools, List<FlavorOption> flavorOptions) {}

    private final MenuMapper db;

    RecipeKnowledgeBase(MenuMapper db) { this.db = db; }

    Index index() {
        Map<Integer, Entry> result = new LinkedHashMap<>();
        for (Entry entry : db.knowledgeEntries()) result.put(entry.recipeId(), entry);
        Map<Integer, Set<String>> flavors = new HashMap<>();
        for (FlavorTag tag : db.knowledgeFlavors())
            flavors.computeIfAbsent(tag.recipeId(), ignored -> new HashSet<>()).add(tag.flavor());
        return new Index(result, flavors);
    }

    int relevance(Index index, Dish dish, String query) {
        if (dish == null || query == null || query.isBlank()) return 0;
        Entry entry = index.entries().get(dish.id());
        if (entry == null) return 0;
        String q = query.toLowerCase(Locale.ROOT);
        int score = switch (entry.kind()) {
            case "SOUP" -> q.contains("汤") ? 12 : 0;
            case "PORRIDGE" -> q.contains("粥") ? 12 : 0;
            case "RICE" -> q.contains("米饭") || q.contains("焖饭") || q.contains("一锅饭") ? 12 : 0;
            case "NOODLE" -> q.contains("面") ? 12 : 0;
            case "STIR_FRY" -> q.contains("炒") ? 7 : 0;
            case "BRAISE" -> q.contains("焖") || q.contains("炖") ? 8 : 0;
            case "BOIL" -> q.contains("煮") ? 6 : 0;
            case "STEAM" -> q.contains("蒸") ? 8 : 0;
            default -> 0;
        };
        for (String keyword : entry.keywords().split(",")) {
            String term = keyword.strip().toLowerCase(Locale.ROOT);
            if (term.length() >= 2 && q.contains(term)) score += 3;
        }
        if ((q.contains("快手") || q.contains("快速") || q.contains("没时间")) && dish.minutes() <= 15)
            score += 6;
        Set<String> flavors = index.flavors().getOrDefault(dish.id(), Set.of());
        if (q.contains("辣") && flavors.contains("SPICY")) score += 8;
        if (q.contains("酸") && flavors.contains("SOUR")) score += 8;
        return score;
    }

    List<Document> documents(String query, Collection<Dish> candidates, int limit, Index index) {
        if (limit < 1) return List.of();
        String safeQuery = query == null ? "" : query.strip();
        var selected = candidates.stream()
                .filter(dish -> index.entries().containsKey(dish.id()))
                .filter(dish -> safeQuery.isEmpty() || relevance(index, dish, safeQuery) > 0)
                .sorted(Comparator.comparingInt((Dish dish) -> relevance(index, dish, safeQuery)).reversed()
                        .thenComparingInt(Dish::id))
                .limit(limit)
                .toList();
        if (selected.isEmpty()) return List.of();
        var ids = selected.stream().map(Dish::id).toList();
        var lines = db.linesByDish(ids, 1);
        var flavors = db.flavorsByDish(ids);
        Map<Integer, List<String>> steps = new HashMap<>(), tools = new HashMap<>();
        for (var row : db.stepsBatch(ids))
            steps.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>()).add(row.instruction());
        for (var row : db.requiredToolsBatch(ids))
            tools.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>()).add(row.name());
        return selected.stream().map(dish -> {
            int id = dish.id();
            Entry entry = index.entries().get(id);
            return new Document(id, dish.title(), entry.kind(),
                    Arrays.stream(entry.keywords().split(",")).map(String::strip).filter(s -> !s.isBlank()).toList(),
                    entry.sourceRef(), dish.intro(),
                    lines.getOrDefault(id, List.of()).stream().map(RecipeLine::name).toList(),
                    steps.getOrDefault(id, List.of()), tools.getOrDefault(id, List.of()),
                    flavors.getOrDefault(id, List.of()));
        }).toList();
    }

    List<Document> search(String query, int limit) {
        return documents(query, db.dishes(), limit, index());
    }
}
