package cn.shiguang.kitchen;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/nutrition")
class RecipeNutritionController {
    record SummaryRequest(List<RecipeNutritionService.Food> foods, boolean includeItems) {}
    private final RecipeNutritionService service;
    RecipeNutritionController(RecipeNutritionService service) { this.service = service; }

    @GetMapping("/complete-recipes")
    List<Integer> completeRecipes() { return service.completeRecipeIds(); }

    @GetMapping("/recipes/{id}")
    RecipeNutritionService.Estimate recipe(@PathVariable int id,
                                           @RequestParam(defaultValue = "1") int servings) {
        try { return service.recipe(id, servings); }
        catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, invalid.getMessage());
        }
    }

    @PostMapping("/summary")
    RecipeNutritionService.Summary summary(@RequestBody SummaryRequest request) {
        try { return service.summary(request.foods(), request.includeItems()); }
        catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, invalid.getMessage());
        }
    }
}
