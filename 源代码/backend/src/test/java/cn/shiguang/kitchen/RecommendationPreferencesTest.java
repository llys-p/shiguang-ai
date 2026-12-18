package cn.shiguang.kitchen;

import java.util.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:recommendation_preferences;MODE=MySQL;DATABASE_TO_LOWER=TRUE", "kitchen.ai.url=", "kitchen.ai.model="})
@AutoConfigureMockMvc
class RecommendationPreferencesTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;
    @Autowired RecommendationPreferences service;
    @Autowired PantryMatcher matcher;
    @Autowired MenuMapper menu;

    private String session() throws Exception {
        String body = api.perform(post("/api/plan-sessions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).path("token").asText();
    }

    @Test void settingsAreValidatedPersistedAndIsolatedByRole() throws Exception {
        String first = session(), second = session();
        var settings = new RecommendationPreferences.Settings("delicious",
                RecommendationPreferences.fromList(RecommendationPreferences.PRESETS.get("delicious")), 0, null);
        api.perform(put("/api/recommendation-preferences").header("Authorization", first)
                .contentType("application/json").content(json.writeValueAsString(settings)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        api.perform(get("/api/recommendation-preferences").header("Authorization", first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mode").value("delicious"));
        api.perform(get("/api/recommendation-preferences").header("Authorization", second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.mode").value("balanced"));
        api.perform(put("/api/recommendation-preferences").header("Authorization", first)
                .contentType("application/json").content(json.writeValueAsString(settings)))
                .andExpect(status().isConflict());
        var zero = new RecommendationPreferences.Settings("custom", Map.of("taste", 0, "nutrition", 0,
                "pantry", 0, "budget", 0, "convenience", 0, "exploration", 0), 1, null);
        api.perform(put("/api/recommendation-preferences").header("Authorization", first)
                .contentType("application/json").content(json.writeValueAsString(zero)))
                .andExpect(status().isBadRequest());
    }

    @Test void realCandidatesChangeWithWeightsAndUnknownPricesAreNotZero() {
        var ingredients = menu.ingredients().stream().map(Models.Label::id).collect(java.util.stream.Collectors.toSet());
        var tools = menu.tools().stream().map(Models.Label::id).collect(java.util.stream.Collectors.toSet());
        var candidates = matcher.match(new PantryMatcher.Request(1, ingredients, tools, Set.of(),
                Map.of(1, 5000, 2, 5000, 3, 5000), Set.of(), true));
        assertTrue(candidates.size() > 5);
        var signals = new RecommendationPreferences.Signals(Set.of(), Set.of(), Set.of(), "FITNESS");
        var pantry = service.rank(candidates, new RecommendationPreferences.Settings("custom",
                Map.of("taste", 0, "nutrition", 0, "pantry", 100, "budget", 0, "convenience", 0, "exploration", 0), 0, null), signals);
        var easy = service.rank(candidates, new RecommendationPreferences.Settings("custom",
                Map.of("taste", 0, "nutrition", 0, "pantry", 0, "budget", 0, "convenience", 100, "exploration", 0), 0, null), signals);
        assertNotEquals(pantry.stream().map(item -> item.recipe().dish().id()).toList(),
                easy.stream().map(item -> item.recipe().dish().id()).toList());
        assertNull(easy.get(0).dimensions().get("budget"));
        assertTrue(easy.get(0).unavailable().contains("budget"));
    }

    @Test void mealSuggestionsUseSavedRoleWeights() throws Exception {
        String owner = session();
        var stock = new LinkedHashMap<Integer, Integer>();
        menu.ingredients().forEach(item -> stock.put(item.id(), 5000));
        var request = new LinkedHashMap<String, Object>();
        request.put("servings", 1);
        request.put("tools", menu.tools().stream().map(Models.Label::id).toList());
        request.put("avoid", List.of());
        request.put("stockGrams", stock);
        request.put("requestText", "");
        request.put("goal", "FITNESS");
        request.put("recentRecipeIds", List.of());
        var pantry = new RecommendationPreferences.Settings("custom", Map.of("taste", 0, "nutrition", 0,
                "pantry", 100, "budget", 0, "convenience", 0, "exploration", 0), 0, null);
        api.perform(put("/api/recommendation-preferences").header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(pantry)))
                .andExpect(status().isOk());
        var first = api.perform(post("/api/ai/meal-suggestions").header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(request)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var easy = new RecommendationPreferences.Settings("custom", Map.of("taste", 0, "nutrition", 0,
                "pantry", 0, "budget", 0, "convenience", 100, "exploration", 0), 1, null);
        api.perform(put("/api/recommendation-preferences").header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(easy)))
                .andExpect(status().isOk());
        var second = api.perform(post("/api/ai/meal-suggestions").header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(request)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertNotEquals(json.readTree(first).findValuesAsText("title"), json.readTree(second).findValuesAsText("title"));
    }
}
