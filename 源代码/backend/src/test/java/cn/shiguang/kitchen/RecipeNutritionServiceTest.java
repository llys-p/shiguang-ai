package cn.shiguang.kitchen;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:nutritionv4;MODE=MySQL;DATABASE_TO_LOWER=TRUE")
class RecipeNutritionServiceTest {
    @Autowired RecipeNutritionService nutrition;

    @Test void completeSoupScalesWithServingsAndExposesSource() {
        var one = nutrition.recipe(2, 1);
        var two = nutrition.recipe(2, 2);
        assertTrue(one.complete());
        assertEquals(new BigDecimal("96.4"), one.perServing().kcal());
        assertEquals(new BigDecimal("192.8"), two.total().kcal());
        assertEquals(one.perServing(), two.perServing());
        assertEquals(2, one.fdcIds().size());
    }

    @Test void unknownIngredientsAndUnquantifiedOilDoNotProduceFullDishTotals() {
        var fried = nutrition.recipe(1, 1);
        assertFalse(fried.complete());
        assertNull(fried.total());
        assertTrue(fried.missing().stream().anyMatch(item -> item.contains("油")));
        var unknown = nutrition.summary(List.of(new RecipeNutritionService.Food(null, null, "自制杂粮饭", 200)));
        assertFalse(unknown.complete());
        assertNull(unknown.total());
        assertEquals(1, unknown.missing().size());
    }

    @Test void exactIngredientAndRecipeSummaryRemainsSeparateFromIncompleteItems() {
        var summary = nutrition.summary(List.of(new RecipeNutritionService.Food(2, 1, null, null),
                new RecipeNutritionService.Food(null, null, "番茄", 100)));
        assertTrue(summary.complete());
        assertEquals(new BigDecimal("114.4"), summary.total().kcal());
        assertEquals(2, summary.coveredItems());
        var partial = nutrition.summary(List.of(new RecipeNutritionService.Food(1, 1, null, null),
                new RecipeNutritionService.Food(null, null, "番茄", 100)));
        assertFalse(partial.complete());
        assertNull(partial.total());
        assertEquals(new BigDecimal("18.0"), partial.knownOnly().kcal());
    }

    @Test void explicitlyUnquantifiedCustomDishNeverBecomesOneGramIngredient() {
        var summary = nutrition.summary(List.of(
                new RecipeNutritionService.Food(null, null, "番茄", null, null, true)));
        assertFalse(summary.complete());
        assertEquals(0, summary.coveredItems());
        assertEquals(1, summary.listedItems());
        assertEquals(new BigDecimal("0.0"), summary.knownOnly().kcal());
        assertTrue(summary.missing().get(0).contains("自定义菜/成分未核算"));
    }

    @Test void changedIngredientsDoNotInheritCatalogNutrition() {
        var altered = new RecipeNutritionService.Food(2, 2, null, null, BigDecimal.ONE, false,
                List.of(new RecipeNutritionService.IngredientAmount(1, 100)));
        var original = new RecipeNutritionService.Food(2, 1, null, null, BigDecimal.ONE);
        var result = nutrition.summary(List.of(altered, original), true);
        assertFalse(result.items().get(0).complete());
        assertNull(result.items().get(0).total());
        assertEquals(new BigDecimal("96.4"), result.items().get(1).total().kcal());
        assertEquals(1, result.coveredItems());
        assertFalse(result.complete());
        assertNull(result.total());
        assertTrue(result.missing().get(0).contains("食材或用量已变更"));
    }

    @Test void planningCandidatesAreDerivedFromCompleteCalculationsAndActualPortionsScale() {
        var ids = nutrition.completeRecipeIds();
        assertTrue(ids.contains(2));
        assertFalse(ids.contains(1));
        var half = nutrition.summary(List.of(new RecipeNutritionService.Food(2, 2, null, null,
                new BigDecimal("0.5"))));
        assertTrue(half.complete());
        assertEquals(new BigDecimal("48.2"), half.total().kcal());
    }
}
