package cn.shiguang.kitchen;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static cn.shiguang.kitchen.Models.*;

/** Ingredient-weight calculations; unknown ingredients never silently become zero. */
@Service
class RecipeNutritionService {
    static final String SOURCE = "USDA FoodData Central SR Legacy 2018-04 (CC0)";
    static final String NOTE = "按菜谱列出的食材重量和来源食物状态估算；烹调损失、品牌、额外油盐和实际入口份量可能不同。";
    record Nutrients(BigDecimal kcal, BigDecimal protein, BigDecimal carbs,
                     BigDecimal fat, BigDecimal fiber) {
        static Nutrients zero() { return new Nutrients(BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO); }
        Nutrients add(Nutrients other) { return new Nutrients(kcal.add(other.kcal),
                protein.add(other.protein), carbs.add(other.carbs), fat.add(other.fat), fiber.add(other.fiber)); }
        Nutrients scale(double factor) { BigDecimal f = BigDecimal.valueOf(factor);
            return new Nutrients(kcal.multiply(f), protein.multiply(f), carbs.multiply(f),
                    fat.multiply(f), fiber.multiply(f)); }
        Nutrients rounded() { return new Nutrients(round(kcal), round(protein), round(carbs),
                round(fat), round(fiber)); }
        private static BigDecimal round(BigDecimal n) { return n.setScale(1, RoundingMode.HALF_UP); }
    }
    record Estimate(boolean complete, Nutrients total, Nutrients perServing, Nutrients knownIngredients,
                    List<String> missing, int coveredIngredients, int listedIngredients,
                    String source, String note, List<Integer> fdcIds) {}
    record Food(Integer recipeId, Integer servings, String name, Integer grams, BigDecimal portion) {
        Food(Integer recipeId, Integer servings, String name, Integer grams) {
            this(recipeId, servings, name, grams, null);
        }
    }
    record Summary(boolean complete, Nutrients total, Nutrients knownOnly, List<String> missing,
                   int coveredItems, int listedItems, String source, String note) {}
    private record FoodData(int fdcId, Nutrients per100g) {}

    private final MenuMapper recipes;
    private final JdbcTemplate jdbc;
    RecipeNutritionService(MenuMapper recipes, JdbcTemplate jdbc) {
        this.recipes = recipes; this.jdbc = jdbc;
    }

    List<Integer> completeRecipeIds() {
        return recipes.dishes().stream().map(Dish::id).filter(id -> recipe(id, 1).complete()).toList();
    }

    Estimate recipe(int recipeId, int servings) {
        if (servings < 1 || servings > 12) throw new IllegalArgumentException("人数需为 1～12。");
        if (recipes.dish(recipeId) == null) throw new IllegalArgumentException("菜谱不存在。");
        List<Line> items = recipes.items(recipeId, servings);
        Nutrients known = Nutrients.zero();
        Set<String> missing = new LinkedHashSet<>();
        Set<Integer> fdcIds = new LinkedHashSet<>();
        int covered = 0;
        for (Line item : items) {
            FoodData data = byIngredientId(item.id());
            if (data == null) missing.add(item.name());
            else { known = known.add(data.per100g().scale(item.grams() / 100.0));
                fdcIds.add(data.fdcId()); covered++; }
        }
        if (recipes.steps(recipeId).stream().anyMatch(RecipeNutritionService::mentionsUnquantifiedOil))
            missing.add("烹调用油（未列用量）");
        boolean complete = !items.isEmpty() && missing.isEmpty();
        return new Estimate(complete, complete ? known.rounded() : null,
                complete ? known.scale(1.0 / servings).rounded() : null, known.rounded(),
                List.copyOf(missing), covered, items.size(), SOURCE, NOTE, List.copyOf(fdcIds));
    }

    Summary summary(List<Food> foods) {
        if (foods == null || foods.size() > 100) throw new IllegalArgumentException("一次最多核算 100 项。");
        Nutrients known = Nutrients.zero();
        Set<String> missing = new LinkedHashSet<>();
        int covered = 0;
        for (Food food : foods) {
            if (food == null || (food.recipeId() == null) == (food.name() == null))
                throw new IllegalArgumentException("每项须填写菜谱 ID 或食材名称之一。");
            if (food.recipeId() != null) {
                if (food.portion() != null && (food.portion().doubleValue() <= 0 || food.portion().doubleValue() > 12))
                    throw new IllegalArgumentException("实际食用份量需在 0～12 人份之间。");
                Estimate estimate = recipe(food.recipeId(), food.servings() == null ? 1 : food.servings());
                if (estimate.complete()) {
                    known = known.add(food.portion() == null ? estimate.total()
                            : estimate.perServing().scale(food.portion().doubleValue()));
                    covered++;
                }
                else missing.add("菜谱 " + food.recipeId() + "：" + String.join("、", estimate.missing()));
            } else {
                if (food.name().isBlank() || food.name().length() > 60 || food.grams() == null
                        || food.grams() < 1 || food.grams() > 5000)
                    throw new IllegalArgumentException("食材名称或重量无效。");
                FoodData data = byIngredientName(food.name());
                if (data == null) missing.add(food.name() + "（无精确成分匹配）");
                else { known = known.add(data.per100g().scale(food.grams() / 100.0)); covered++; }
            }
        }
        boolean complete = missing.isEmpty() && !foods.isEmpty();
        return new Summary(complete, complete ? known.rounded() : null, known.rounded(),
                List.copyOf(missing), covered, foods.size(), SOURCE, NOTE);
    }

    private FoodData byIngredientId(int id) {
        List<FoodData> found = jdbc.query("""
                SELECT fdc_id, kcal_per_100g, protein_per_100g, carbs_per_100g,
                       fat_per_100g, fiber_per_100g FROM ingredient_nutrition WHERE ingredient_id=?
                """, (rs, row) -> new FoodData(rs.getInt("fdc_id"), new Nutrients(
                rs.getBigDecimal("kcal_per_100g"), rs.getBigDecimal("protein_per_100g"),
                rs.getBigDecimal("carbs_per_100g"), rs.getBigDecimal("fat_per_100g"),
                rs.getBigDecimal("fiber_per_100g"))), id);
        return found.isEmpty() ? null : found.get(0);
    }
    private FoodData byIngredientName(String name) {
        List<Integer> ids = jdbc.query("SELECT id FROM ingredient WHERE name=?",
                (rs, row) -> rs.getInt(1), name.trim());
        return ids.size() == 1 ? byIngredientId(ids.get(0)) : null;
    }
    private static boolean mentionsUnquantifiedOil(String step) {
        return step.matches("(?s).*(?:少许油|倒入.{0,6}油|加入.{0,6}油|锅中放油|热油|食用油|植物油).*" );
    }
}
