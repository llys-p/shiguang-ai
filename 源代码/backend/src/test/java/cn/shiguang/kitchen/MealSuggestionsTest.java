package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:meal;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
        "kitchen.ai.url=", "kitchen.ai.model="})
@AutoConfigureMockMvc
class MealSuggestionsTest {
    private static final String QUERY = """
            {"servings":2,"tools":[1],"avoid":[],"stockGrams":{"1":299,"2":200},
            "requestText":"想做番茄炒蛋","goal":"BALANCE","recentRecipeIds":[]}
            """;

    @Autowired MockMvc api;
    @Autowired MenuMapper db;
    @Autowired ObjectMapper json;

    @Test void statusExplainsWhenAiIsNotConfigured() throws Exception {
        api.perform(get("/api/ai/status")).andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(false))
                .andExpect(jsonPath("$.provider").value("规则推荐"));
    }

    private ResultActions request(String body) throws Exception {
        return api.perform(post("/api/ai/meal-suggestions").contentType("application/json").content(body));
    }

    @Test void fallbackRespectsToolsAndReportsServingScaledShortages() throws Exception {
        request(QUERY).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(lessThanOrEqualTo(3)))
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(2))))
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(3))))
                .andExpect(jsonPath("$[0].dish.id").value(1))
                .andExpect(jsonPath("$[0].source").value("规则建议"))
                .andExpect(jsonPath("$[0].matched[0]").value("鸡蛋"))
                .andExpect(jsonPath("$[0].missing[0]").value("番茄"))
                .andExpect(jsonPath("$[0].shortages[0].id").value(1))
                .andExpect(jsonPath("$[0].shortages[0].name").value("番茄"))
                .andExpect(jsonPath("$[0].shortages[0].grams").value(1))
                .andExpect(jsonPath("$[0].percent").value(50));
        request(QUERY.replace("\"avoid\":[]", "\"avoid\":[1]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(1))))
                .andExpect(jsonPath("$[0].dish.id").value(4));
        request(QUERY.replace("想做番茄炒蛋", "对鸡蛋过敏"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(1))))
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(4))));
        request(QUERY.replace("\"tools\":[1]", "\"tools\":[]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].dish.id", everyItem(is(33))));
        request(QUERY.replace("想做番茄炒蛋", "想喝汤"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test void requestAndRecentRecipesAffectFallbackOrder() throws Exception {
        String soups = QUERY.replace("\"tools\":[1]", "\"tools\":[2]")
                .replace("{\"1\":299,\"2\":200}", "{\"4\":200}");
        request(soups.replace("想做番茄炒蛋", "想做香菇豆腐汤"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].dish.id").value(2));
        request(soups.replace("想做番茄炒蛋", "").replace("\"recentRecipeIds\":[]", "\"recentRecipeIds\":[5]"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].dish.id").value(2));
        request(soups.replace("想做番茄炒蛋", "想吃汤菜"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].dish.title", everyItem(containsString("汤"))));
    }

    @Test void profilePreferencesAndDishFeedbackAffectNextSuggestion() throws Exception {
        request(QUERY.replace("\"recentRecipeIds\":[]", "\"recentRecipeIds\":[],\"dislikedRecipeIds\":[1]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(1))));
        String blank = QUERY.replace("想做番茄炒蛋", "");
        request(blank.replace("\"recentRecipeIds\":[]", "\"recentRecipeIds\":[],\"likedIngredients\":[3]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].dish.id").value(4));
    }

    @Test void priorityIngredientsReachAiMatchingAndReasons() throws Exception {
        request(QUERY.replace("\"recentRecipeIds\":[]", "\"recentRecipeIds\":[],\"priorityIngredients\":[2]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].dish.id").value(1))
                .andExpect(jsonPath("$[0].priorityHits").value(1))
                .andExpect(jsonPath("$[0].reasons", hasItem(containsString("会优先用掉你标记的鸡蛋"))));
    }

    @Test void sourSpicyVariationUsesPantryAndWorkoutContext() throws Exception {
        String body = """
                {"servings":2,"tools":[1],"avoid":[],
                "stockGrams":{"1":300,"2":200,"41":6,"42":10},
                "requestText":"想吃酸辣一点的番茄炒蛋","goal":"FITNESS","recentRecipeIds":[],
                "taste":["SPICY","SOUR"],"pantryFirst":true,"trainingKind":"STRENGTH",
                "activityMinutes":45,"activityKcal":250,"todayFoodGrams":{"STAPLE":200}}
                """;
        request(body).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].dish.id").value(1))
                .andExpect(jsonPath("$[0].flavorExtras[*].id", hasItems(41, 42)))
                .andExpect(jsonPath("$[0].flavorTips", hasItem(containsString("冰箱有"))))
                .andExpect(jsonPath("$[0].pantryUsed", hasItems("番茄", "鸡蛋")))
                .andExpect(jsonPath("$[0].reasons", hasItem(containsString("力量训练"))))
                .andExpect(jsonPath("$[0].shortages.length()").value(0));
        request(body.replace("\"avoid\":[]", "\"avoid\":[41]"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test void pantryFirstDoesNotSuggestUnrelatedIngredients() throws Exception {
        String body = """
                {"servings":2,"tools":[1,2,3],"avoid":[],"stockGrams":{"1":300},
                "requestText":"","goal":"BALANCE","recentRecipeIds":[],"pantryFirst":true}
                """;
        request(body).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].pantryUsed[*]", everyItem(is("番茄"))));
    }

    @Test void rejectsInvalidInput() throws Exception {
        for (String invalid : List.of(
                QUERY.replace("\"servings\":2", "\"servings\":13"),
                QUERY.replace("\"servings\":2", "\"servings\":2.5"),
                QUERY.replace("\"tools\":[1]", "\"tools\":[null]"),
                QUERY.replace("\"1\":299", "\"1\":-1"),
                QUERY.replace("\"1\":299", "\"1\":299.5"),
                QUERY.replace("BALANCE", "OTHER"),
                QUERY.replace("想做番茄炒蛋", "汤".repeat(201)))) {
            request(invalid).andExpect(status().isBadRequest());
        }
    }

    @Test void modelSelectionsUseEligibleIdsAndVerifiedReasons() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var answer = new AtomicReference<>("{\"choices\":[{\"id\":4,\"highlight\":1}]}");
        var sentBody = new AtomicReference<String>();
        server.createContext("/chat", exchange -> {
            try (exchange) {
                sentBody.set(new String(exchange.getRequestBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
                byte[] payload = json.writeValueAsBytes(Map.of("choices",
                        List.of(Map.of("message", Map.of("content", answer.get())))));
                exchange.sendResponseHeaders(200, payload.length);
                exchange.getResponseBody().write(payload);
            }
        });
        server.start();
        try {
            var advisor = new MealSuggestions(db, new PantryMatcher(db), json,
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/chat",
                    "test-model", "");
            var input = new MealSuggestions.Input(BigDecimal.valueOf(2), Set.of(1), Set.of(),
                    Map.of(1, BigDecimal.valueOf(299), 2, BigDecimal.valueOf(200)), "想做番茄炒蛋，也想吃西葫芦", "BALANCE", Set.of());
            var result = advisor.suggest(input);
            assertEquals(4, result.get(0).dish().id());
            assertEquals("AI 建议", result.get(0).source());
            assertTrue(result.get(0).reason().contains("按所选人数，还需补充西葫芦"));
            assertTrue(result.get(0).reasons().size() >= 2, "应给出多条推荐理由");
            assertEquals("用到你提到的西葫芦", result.get(0).reasons().get(0));
            assertEquals("简单补充", MealSuggestions.categoryLabel(result.get(0).category()));
            assertTrue(sentBody.get().contains("想做番茄炒蛋，也想吃西葫芦"));
            assertTrue(sentBody.get().contains("verifiedReasons"));

            for (String invalid : List.of(
                    "{\"choices\":[{\"id\":999999,\"highlight\":0}]}",
                    "{\"choices\":[{\"id\":3,\"highlight\":0}]}",
                    "{\"choices\":[{\"id\":4,\"highlight\":99}]}",
                    "{\"choices\":[{\"id\":4,\"highlight\":0},{\"id\":4,\"highlight\":1}]}")) {
                answer.set(invalid);
                result = advisor.suggest(input);
                assertEquals(1, result.get(0).dish().id());
                assertEquals("规则建议", result.get(0).source());
            }
            answer.set("{\"choices\":[{\"id\":4,\"highlight\":0,\"reason\":\"编造的营养结论\"}]}");
            result = advisor.suggest(input);
            assertEquals("AI 建议", result.get(0).source());
            assertEquals("用到你提到的西葫芦", result.get(0).reasons().get(0));
            assertFalse(result.get(0).reason().contains("营养"));
        } finally {
            server.stop(0);
        }
    }

    @Test void pantryDraftUsesOnlyAvailableFoodAndRejectsInventedIngredients() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var answer = new AtomicReference<>("""
                {"title":"酸辣番茄豆腐","minutes":15,"toolId":1,
                 "ingredients":[{"id":1,"grams":150},{"id":4,"grams":200},{"id":41,"grams":4},{"id":42,"grams":6}],
                 "steps":["番茄、豆腐切块，小米椒切碎。","炒锅炒熟番茄和豆腐，加入小米椒、米醋炒匀。"]}
                """);
        server.createContext("/chat", exchange -> {
            try (exchange) {
                byte[] payload = json.writeValueAsBytes(Map.of("choices",
                        List.of(Map.of("message", Map.of("content", answer.get())))));
                exchange.sendResponseHeaders(200, payload.length);
                exchange.getResponseBody().write(payload);
            }
        });
        server.start();
        try {
            var advisor = new MealSuggestions(db, new PantryMatcher(db), json,
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/chat", "test-model", "");
            var input = new MealSuggestions.Input(BigDecimal.valueOf(2), Set.of(1), Set.of(),
                    Map.of(1, BigDecimal.valueOf(300), 4, BigDecimal.valueOf(200),
                            41, BigDecimal.valueOf(10), 42, BigDecimal.valueOf(20)),
                    "想吃酸辣一点", "FITNESS", Set.of());
            var response = advisor.pantryDraft(input);
            assertEquals(200, response.getStatusCode().value());
            assertEquals("酸辣番茄豆腐", response.getBody().title());
            assertEquals(4, response.getBody().ingredients().size());
            assertTrue(response.getBody().reasons().stream().anyMatch(line -> line.contains("健身目标")));
            answer.set(answer.get().replace("{\"id\":1,\"grams\":150}", "{\"id\":1,\"grams\":301}"));
            assertEquals(503, advisor.pantryDraft(input).getStatusCode().value());
            answer.set("""
                    {"title":"番茄豆腐","minutes":15,"toolId":1,
                     "ingredients":[{"id":1,"grams":150},{"id":4,"grams":200}],
                     "steps":["番茄豆腐切块。","加入鸡胸肉炒熟。"]}
                    """);
            assertEquals(503, advisor.pantryDraft(input).getStatusCode().value());
        } finally {
            server.stop(0);
        }
    }
}
