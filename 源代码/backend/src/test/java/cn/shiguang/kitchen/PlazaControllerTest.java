package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:plaza;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model=" })
@AutoConfigureMockMvc
class PlazaControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;

    @Test void cookingIndexMatchesEveryDetailAtThreeServings() throws Exception {
        var index = json.readTree(api.perform(get("/api/plaza/cooking-index"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        int total = json.readTree(api.perform(get("/api/plaza/recipes"))
                .andReturn().getResponse().getContentAsByteArray()).get("total").asInt();
        assertTrue(total > 0);
        assertEquals(total, index.size());
        var seen = new java.util.HashSet<Integer>();
        for (var row : index) {
            int id = row.at("/card/id").asInt();
            assertTrue(seen.add(id));
            var lines = json.readTree(api.perform(get("/api/recipes/" + id).param("servings", "3"))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray()).get("ingredients");
            assertEquals(lines.size(), row.get("amounts").size());
            for (int i = 0; i < lines.size(); i++) {
                var amount = row.get("amounts").get(i);
                assertEquals(lines.get(i).get("id"), amount.get("id"));
                assertEquals(lines.get(i).get("grams").asInt(), 3 * amount.get("gramsPerPerson").asInt());
            }
        }
    }

    private String session() throws Exception {
        String body = api.perform(post("/api/plan-sessions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).path("token").asText();
    }

    @Test void homeExposesRealCatalogAndOnlyNonEmptyGroups() throws Exception {
        api.perform(get("/api/plaza/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total", greaterThan(20)))
                .andExpect(jsonPath("$.todayPicks.length()", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.topics.length()", greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$.quickGroups.length()", greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$.guesses.length()", lessThanOrEqualTo(6)));
    }

    @Test void searchMatchesRecipeNameIngredientAndTopicRules() throws Exception {
        api.perform(get("/api/plaza/recipes").param("q", "番茄"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].title", hasItem("番茄炒蛋")));
        api.perform(get("/api/plaza/recipes").param("topic", "quick-10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].minutes", everyItem(lessThanOrEqualTo(15))));
        api.perform(get("/api/plaza/recipes").param("kind", "SOUP").param("maxMinutes", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].kind", everyItem(is("SOUP"))));
        api.perform(get("/api/plaza/recipes").param("topic", "not-a-topic"))
                .andExpect(status().isNotFound());
        api.perform(get("/api/plaza/recipes").param("page", "51"))
                .andExpect(status().isBadRequest());
    }

    @Test void proteinTopicExplainsItUsesIngredientCategoriesNotCalculatedProtein() throws Exception {
        api.perform(get("/api/plaza/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topics[?(@.slug == 'high-protein')].title", contains("含蛋白质主料")))
                .andExpect(jsonPath("$.topics[?(@.slug == 'high-protein')].intro", hasItem(containsString("未计算每份蛋白质克数"))))
                .andExpect(jsonPath("$.quickGroups[?(@.key == 'protein')].label", contains("含蛋白质主料")));
    }

    @Test void favoritesStayInsideOneRole() throws Exception {
        String owner = session(), other = session();
        api.perform(put("/api/plaza/favorites/2")).andExpect(status().isUnauthorized());
        api.perform(put("/api/plaza/favorites/2").header("Authorization", owner)).andExpect(status().isOk());
        api.perform(put("/api/plaza/favorites/2").header("Authorization", owner)).andExpect(status().isOk());
        api.perform(put("/api/plaza/favorites/999").header("Authorization", owner)).andExpect(status().isNotFound());
        api.perform(get("/api/plaza/favorites").header("Authorization", owner))
                .andExpect(jsonPath("$.ids", contains(2)));
        api.perform(get("/api/plaza/favorites").header("Authorization", other))
                .andExpect(jsonPath("$.ids", empty()));
        api.perform(delete("/api/plaza/favorites/2").header("Authorization", owner)).andExpect(status().isOk());
        api.perform(get("/api/plaza/favorites").header("Authorization", owner))
                .andExpect(jsonPath("$.ids", empty()));
    }

    @Test void recentViewsFeedGuessButNeverFollowTheUserForever() throws Exception {
        api.perform(get("/api/plaza/home").param("recent", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.guesses.length()", greaterThan(0)))
                .andExpect(jsonPath("$.guesses[*].id", not(hasItem(2))));
        String body = api.perform(get("/api/plaza/home").param("recent", "2"))
                .andReturn().getResponse().getContentAsString();
        assertEquals(6, json.readTree(body).path("guesses").size());
    }
}
