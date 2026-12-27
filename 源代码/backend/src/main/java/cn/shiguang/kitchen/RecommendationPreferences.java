package cn.shiguang.kitchen;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static cn.shiguang.kitchen.Models.*;

/** One ranking policy shared by local recommendations and the AI candidate list. */
@Service
class RecommendationPreferences {
    static final List<String> DIMENSIONS = List.of("taste", "nutrition", "pantry", "budget", "convenience", "exploration");
    static final Map<String, List<Integer>> PRESETS = Map.of(
            "balanced", List.of(25, 25, 20, 10, 10, 10),
            "delicious", List.of(50, 15, 10, 5, 10, 10),
            "fitness", List.of(15, 50, 15, 5, 10, 5),
            "economy", List.of(15, 15, 25, 35, 5, 5),
            "easy", List.of(20, 15, 15, 5, 40, 5),
            "clear-fridge", List.of(15, 15, 55, 5, 5, 5));

    record Settings(String mode, Map<String, Integer> weights, int version, String updatedAt) {}
    record Signals(Set<Integer> likedIngredients, Set<Integer> dislikedIngredients,
                   Set<Integer> recentRecipeIds, String goal) {}
    record Ranked(ScoredRecipe recipe, double score, Map<String, Integer> dimensions,
                  List<String> unavailable) {}

    private final JdbcTemplate jdbc;
    private final MenuMapper menu;
    RecommendationPreferences(JdbcTemplate jdbc, MenuMapper menu) { this.jdbc = jdbc; this.menu = menu; }

    static Settings defaults() { return new Settings("balanced", fromList(PRESETS.get("balanced")), 0, null); }
    static Map<String, Integer> fromList(List<Integer> numbers) {
        Map<String, Integer> result = new LinkedHashMap<>();
        for (int i = 0; i < DIMENSIONS.size(); i++) result.put(DIMENSIONS.get(i), numbers.get(i));
        return result;
    }
    static Settings validate(Settings input) {
        if (input == null || input.weights() == null || input.weights().size() != DIMENSIONS.size()
                || !input.weights().keySet().equals(new HashSet<>(DIMENSIONS))) bad("请设置六项推荐偏好");
        int sum = 0;
        for (String key : DIMENSIONS) {
            Integer value = input.weights().get(key);
            if (value == null || value < 0 || value > 100) bad("推荐权重须在 0～100 之间");
            sum += value;
        }
        if (sum == 0) bad("至少选择一项推荐偏好");
        String mode = input.mode() == null ? "custom" : input.mode();
        if (!PRESETS.containsKey(mode) && !"custom".equals(mode)) bad("推荐模式无效");
        return new Settings(mode, Map.copyOf(input.weights()), input.version(), input.updatedAt());
    }
    private static void bad(String message) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }

    Settings load(String owner) {
        if (owner == null) return defaults();
        var rows = jdbc.queryForList("SELECT mode_name, taste_weight, nutrition_weight, pantry_weight, budget_weight, convenience_weight, exploration_weight, version_no, updated_at FROM guest_recommendation_preference WHERE token_hash=?", owner);
        if (rows.isEmpty()) return defaults();
        var row = rows.get(0);
        Map<String, Integer> weights = new LinkedHashMap<>();
        for (String key : DIMENSIONS) weights.put(key, ((Number) row.get(key + "_weight")).intValue());
        return new Settings(String.valueOf(row.get("mode_name")), weights,
                ((Number) row.get("version_no")).intValue(), String.valueOf(row.get("updated_at")));
    }

    @Transactional
    Settings save(String owner, Settings input) {
        Settings valid = validate(input);
        Settings current = load(owner);
        int[] w = DIMENSIONS.stream().mapToInt(valid.weights()::get).toArray();
        if (current.version() == 0) {
            if (valid.version() != 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "推荐设置已更新，请重新载入");
            jdbc.update("INSERT INTO guest_recommendation_preference (token_hash, mode_name, taste_weight, nutrition_weight, pantry_weight, budget_weight, convenience_weight, exploration_weight, version_no) VALUES (?,?,?,?,?,?,?,?,1)", owner, valid.mode(), w[0], w[1], w[2], w[3], w[4], w[5]);
        } else {
            int changed = jdbc.update("UPDATE guest_recommendation_preference SET mode_name=?, taste_weight=?, nutrition_weight=?, pantry_weight=?, budget_weight=?, convenience_weight=?, exploration_weight=?, version_no=version_no+1, updated_at=CURRENT_TIMESTAMP WHERE token_hash=? AND version_no=?", valid.mode(), w[0], w[1], w[2], w[3], w[4], w[5], owner, valid.version());
            if (changed == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "推荐设置已更新，请重新载入");
        }
        return load(owner);
    }

    List<Ranked> rank(List<ScoredRecipe> candidates, Settings settings, Signals signals) {
        return rank(candidates, settings, signals,
                menu.linesByDish(candidates.stream().map(r -> r.dish().id()).toList(), 1));
    }

    List<Ranked> rank(List<ScoredRecipe> candidates, Settings settings, Signals signals,
                      Map<Integer, List<RecipeLine>> linesByDish) {
        Settings valid = validate(settings == null ? defaults() : settings);
        Signals s = signals == null ? new Signals(Set.of(), Set.of(), Set.of(), null) : signals;
        List<Ranked> result = new ArrayList<>();
        for (ScoredRecipe recipe : candidates) {
            List<RecipeLine> lines = linesByDish.getOrDefault(recipe.dish().id(), List.of());
            Set<Integer> ids = new HashSet<>();
            for (RecipeLine line : lines) ids.add(line.id());
            int liked = intersection(ids, s.likedIngredients());
            int disliked = intersection(ids, s.dislikedIngredients());
            Map<String, Integer> scores = new LinkedHashMap<>();
            scores.put("taste", s.likedIngredients() == null || s.likedIngredients().isEmpty() && (s.dislikedIngredients() == null || s.dislikedIngredients().isEmpty()) ? null : clamp(55 + liked * 18 - disliked * 25));
            scores.put("nutrition", nutritionProxy(lines, s.goal()));
            scores.put("pantry", recipe.percent());
            scores.put("budget", null); // No verified ingredient prices: omit for every candidate.
            scores.put("convenience", clamp(100 - Math.max(0, recipe.dish().minutes() - 10) * 2 - Math.max(0, lines.size() - 4) * 4));
            scores.put("exploration", s.recentRecipeIds() == null ? null : s.recentRecipeIds().contains(recipe.dish().id()) ? 20 : 80);
            double weighted = 0, active = 0;
            for (String key : DIMENSIONS) if (scores.get(key) != null) {
                int weight = valid.weights().get(key);
                weighted += scores.get(key) * weight;
                active += weight;
            }
            // If the user gave weight only to unavailable evidence, retain stable pantry order.
            double total = active == 0 ? recipe.percent() : weighted / active;
            result.add(new Ranked(recipe, Math.round(total * 10) / 10d, scores,
                    DIMENSIONS.stream().filter(key -> scores.get(key) == null).toList()));
        }
        result.sort(Comparator.comparingDouble(Ranked::score).reversed()
                .thenComparing(Comparator.comparingInt((Ranked r) -> r.recipe().percent()).reversed())
                .thenComparingInt(r -> r.recipe().dish().id()));
        return result;
    }
    private static int intersection(Set<Integer> ids, Set<Integer> choices) {
        if (choices == null) return 0;
        int count = 0; for (Integer id : choices) if (ids.contains(id)) count++; return count;
    }
    private static int clamp(int value) { return Math.max(0, Math.min(100, value)); }
    private static Integer nutritionProxy(List<RecipeLine> lines, String goal) {
        if (goal == null || goal.isBlank()) return null;
        // Ingredient-group proxy only; never claim calculated calories/macros.
        List<String> names = lines.stream().map(RecipeLine::name).toList();
        boolean protein = names.stream().anyMatch(name -> name.matches(".*(鸡蛋|豆腐|鸡肉|牛肉|猪肉|鱼|虾|瘦肉).*"));
        boolean vegetable = names.stream().anyMatch(name -> name.matches(".*(菜|瓜|番茄|菇|萝卜|西兰花|芦笋|茄子|豆芽).*"));
        return switch (goal) {
            case "FITNESS" -> protein ? 80 : 45;
            case "WEIGHT" -> vegetable ? 75 : 50;
            default -> protein && vegetable ? 75 : protein || vegetable ? 65 : 55;
        };
    }
}
