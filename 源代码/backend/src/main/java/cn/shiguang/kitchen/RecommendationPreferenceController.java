package cn.shiguang.kitchen;

import java.util.*;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import static cn.shiguang.kitchen.Models.*;

@RestController
@RequestMapping("/api/recommendation-preferences")
class RecommendationPreferenceController {
    record PreviewRequest(@Valid Query query, RecommendationPreferences.Settings temporary,
                          Set<Integer> likedIngredients, Set<Integer> dislikedIngredients,
                          Set<Integer> recentRecipeIds, String goal) {}
    private final RecommendationPreferences preferences;
    private final GuestIdentity identity;
    private final PantryMatcher matcher;
    RecommendationPreferenceController(RecommendationPreferences preferences, GuestIdentity identity, PantryMatcher matcher) {
        this.preferences = preferences; this.identity = identity; this.matcher = matcher;
    }
    @GetMapping
    RecommendationPreferences.Settings load(@RequestHeader("Authorization") String authorization) {
        return preferences.load(identity.owner(authorization));
    }
    @PutMapping
    RecommendationPreferences.Settings save(@RequestHeader("Authorization") String authorization,
                                            @RequestBody RecommendationPreferences.Settings settings) {
        return preferences.save(identity.owner(authorization), settings);
    }
    @PostMapping("/preview")
    List<RecommendationPreferences.Ranked> preview(@RequestHeader("Authorization") String authorization,
                                                   @Valid @RequestBody PreviewRequest request) {
        String owner = identity.owner(authorization);
        Query q = request.query();
        if (q == null) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "请选择食材");
        var candidates = matcher.match(new PantryMatcher.Request(q.servings(), q.ingredients(), q.tools(),
                q.avoid(), q.stockGrams(), q.priorityIngredients()));
        var settings = request.temporary() == null ? preferences.load(owner) : RecommendationPreferences.validate(request.temporary());
        return preferences.rank(candidates, settings, new RecommendationPreferences.Signals(
                request.likedIngredients(), request.dislikedIngredients(), request.recentRecipeIds(), request.goal()));
    }
}
