package cn.shiguang.kitchen;

import java.util.*;
import org.springframework.stereotype.Component;
import static cn.shiguang.kitchen.Models.*;

/**
 * 冰箱食材匹配引擎。
 * 选中的食材代表“可用集合”，不是每道菜必须包含的全部食材；
 * 基础匹配度分母始终是菜谱自身的必要食材（CORE/SUPPORT）总数。
 */
@Component
class PantryMatcher {
    private final MenuMapper db;

    PantryMatcher(MenuMapper db) {
        this.db = db;
    }

    record Request(int servings, Set<Integer> ingredients, Set<Integer> tools, Set<Integer> avoid,
                   Map<Integer, Integer> stockGrams, Set<Integer> priorityIngredients,
                   boolean allowFullyMissing) {
        Request(int servings, Set<Integer> ingredients, Set<Integer> tools, Set<Integer> avoid,
                Map<Integer, Integer> stockGrams, Set<Integer> priorityIngredients) {
            this(servings, ingredients, tools, avoid, stockGrams, priorityIngredients, false);
        }
    }

    record Match(List<ScoredRecipe> recipes, Map<Integer, List<RecipeLine>> lines) {}
    private record SwapKey(int recipe, int source) {}

    List<ScoredRecipe> match(Request req) {
        return matchWithLines(req).recipes();
    }

    Match matchWithLines(Request req) {
        var results = new ArrayList<ScoredRecipe>();
        boolean pantryMode = req.stockGrams() != null;
        var priority = req.priorityIngredients() == null ? Set.<Integer>of() : req.priorityIngredients();
        var stock = pantryMode ? req.stockGrams() : Map.<Integer, Integer>of();

        var dishes = db.dishes();
        var ids = dishes.stream().map(Dish::id).toList();
        if (ids.isEmpty()) return new Match(results, Map.of());
        var blocked = new HashSet<Integer>();
        for (var tool : db.requiredToolsBatch(ids))
            if (!req.tools().contains(tool.id())) blocked.add(tool.recipeId());
        var linesByDish = db.linesByDish(ids, req.servings());
        var swaps = new HashMap<SwapKey, List<Option>>();
        for (var row : db.allSwaps()) {
            if (req.avoid().contains(row.targetId())) continue;
            swaps.computeIfAbsent(new SwapKey(row.recipeId(), row.sourceId()), ignored -> new ArrayList<>())
                    .add(new Option(row.targetId(), row.name(), row.gramsPerPerson(), row.note()));
        }
        for (Dish dish : dishes) {
            // 厨具是硬约束，保留 AND 语义
            if (blocked.contains(dish.id())) continue;
            var lines = linesByDish.getOrDefault(dish.id(), List.of());
            if (lines.isEmpty()) continue;
            // 忌口是硬约束
            if (lines.stream().anyMatch(l -> req.avoid().contains(l.id()))) continue;

            var matched = new ArrayList<String>();
            var substitutes = new ArrayList<String>();
            var missing = new ArrayList<MissingLine>();
            int totalRequired = 0, satisfiedRequired = 0, presentRequired = 0, missingCore = 0, priorityHits = 0;

            for (RecipeLine line : lines) {
                int needed = line.grams();
                // 手动模式：选中即视为足量；冰箱模式：按库存克数核对
                int have = pantryMode ? stock.getOrDefault(line.id(), 0)
                        : (req.ingredients().contains(line.id()) ? needed : 0);

                if (line.role() == IngredientRole.SEASONING) {
                    if (have >= needed) {
                        matched.add(line.name());
                        if (priority.contains(line.id())) priorityHits++;
                    } else {
                        // 常备调味料缺失不阻塞，仅提示
                        missing.add(new MissingLine(line.id(), line.name(), line.role().name(),
                                needed, have, needed - have, false));
                    }
                    continue;
                }

                totalRequired++;
                if (have >= needed) {
                    presentRequired++;
                    satisfiedRequired++;
                    matched.add(line.name());
                    if (priority.contains(line.id())) priorityHits++;
                    continue;
                }

                // 有库存但克数不够：算“已备有”，只是需要补量
                if (have > 0) presentRequired++;

                var options = swaps.getOrDefault(new SwapKey(dish.id(), line.id()), List.of());
                Option swap = findAvailableSwap(options, req.servings(),
                        pantryMode, req.ingredients(), stock);
                if (swap != null) {
                    if (have == 0) presentRequired++;
                    satisfiedRequired++;
                    substitutes.add(line.name() + "→" + swap.name());
                    matched.add(swap.name());
                    if (priority.contains(swap.targetId())) priorityHits++;
                    continue;
                }

                if (line.role() == IngredientRole.CORE) missingCore++;
                missing.add(new MissingLine(line.id(), line.name(), line.role().name(),
                        needed, have, needed - have, !options.isEmpty()));
            }

            // 连一样必要食材都完全没备（也没得换）才排除；只是克数不够仍归“简单补充”
            if (presentRequired == 0 && !req.allowFullyMissing()) continue;

            int missingRequired = totalRequired - satisfiedRequired;
            int percent = Math.round(100f * satisfiedRequired / totalRequired);
            MatchCategory category = categorize(satisfiedRequired, totalRequired, presentRequired, missingCore);
            results.add(new ScoredRecipe(dish, category.name(), percent, priorityHits,
                    matched, substitutes, missing));
        }

        results.sort(Comparator
                .comparingInt((ScoredRecipe r) -> categoryRank(r.category()))
                .thenComparing(Comparator.comparingInt(ScoredRecipe::priorityHits).reversed())
                .thenComparing(r -> r.missing().size())
                .thenComparing(Comparator.comparingInt(ScoredRecipe::percent).reversed())
                // 直接匹配优先于依赖替代食材的方案
                .thenComparingInt(r -> r.substitutes().size())
                .thenComparing(r -> r.dish().id()));
        return new Match(results, linesByDish);
    }

    private static int categoryRank(String category) {
        return switch (MatchCategory.valueOf(category)) {
            case READY_TO_COOK -> 0;
            case EASY_SHOP -> 1;
            case AI_FLEX -> 2;
        };
    }

    private static MatchCategory categorize(int satisfiedRequired, int totalRequired,
                                            int presentRequired, int missingCore) {
        if (satisfiedRequired == totalRequired) return MatchCategory.READY_TO_COOK;
        int missingRequired = totalRequired - satisfiedRequired;
        if (satisfiedRequired > 0) {
            if (missingCore == 0 || missingRequired == 1) return MatchCategory.EASY_SHOP;
            return MatchCategory.AI_FLEX;
        }
        // 必要食材都在冰箱里，只是量不够：仍属“简单补充”，只需补量而非补品类
        if (presentRequired == totalRequired) return MatchCategory.EASY_SHOP;
        // 一样必要食材都没有足量备齐：只能算灵活调整（基本要靠采购）
        return MatchCategory.AI_FLEX;
    }

    private Option findAvailableSwap(List<Option> options, int servings,
                                     boolean pantryMode, Set<Integer> ingredients,
                                     Map<Integer, Integer> stock) {
        for (Option option : options) {
            boolean available = pantryMode
                    ? stock.getOrDefault(option.targetId(), 0) >= option.gramsPerPerson() * servings
                    : ingredients.contains(option.targetId());
            if (available) return option;
        }
        return null;
    }
}
