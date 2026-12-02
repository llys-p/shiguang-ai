package cn.shiguang.kitchen;

import java.util.List;
import java.util.Map;
import java.util.Set;
import jakarta.validation.constraints.*;

final class Models {
    private Models() {}
    record Label(int id, String name) {}
    record Dish(int id, String title, int minutes, String intro) {}
    record Line(int id, String name, int grams) {}
    record Option(int targetId, String name, int gramsPerPerson, String note) {}
    record Catalog(List<Label> ingredients, List<Label> tools) {}

    enum IngredientRole { CORE, SUPPORT, SEASONING }
    enum MatchCategory { READY_TO_COOK, EASY_SHOP, AI_FLEX }

    record RecipeLine(int id, String name, int grams, IngredientRole role) {}
    record FlavorOption(String flavor, int ingredientId, String ingredientName,
                        int gramsPerPerson, String instruction) {}

    record MissingLine(int id, String name, String role, int neededGrams,
                       int haveGrams, int deficitGrams, boolean substitutable) {}

    record ScoredRecipe(Dish dish, String category, int percent, int priorityHits,
                        List<String> matched, List<String> substitutes,
                        List<MissingLine> missing) {}

    record Query(@Min(1) @Max(12) int servings,
                 @NotEmpty @Size(max=100) Set<@Positive Integer> ingredients,
                 @NotEmpty @Size(max=50) Set<@Positive Integer> tools,
                 @NotNull @Size(max=100) Set<@Positive Integer> avoid,
                 Map<Integer, Integer> stockGrams,
                 @Size(max=100) Set<@Positive Integer> priorityIngredients,
                 @Size(max=20) Set<@Positive Integer> mustUse) {}
    record Tutorial(String platform, String author, String url) {}
    record RecipeSource(String platform, String author, String sourcePath, String sourceRevision,
                        String originalCalories, String sourceNote) {}
    record Detail(Dish dish, int servings, List<Line> ingredients, List<Label> tools, List<String> steps,
                  Tutorial tutorial, String sourceCalories, String sourceNote) {
        Detail(Dish dish, int servings, List<Line> ingredients, List<Label> tools, List<String> steps) {
            this(dish, servings, ingredients, tools, steps, null, null, null);
        }
    }
    record Swap(@Positive int sourceId, @Min(1) @Max(12) int servings,
                @NotNull @Size(max=100) Set<@Positive Integer> avoid,
                @NotNull @Size(max=100) Set<@Positive Integer> available) {}
    record Suggestion(String source, String note, Detail preview) {}
}
