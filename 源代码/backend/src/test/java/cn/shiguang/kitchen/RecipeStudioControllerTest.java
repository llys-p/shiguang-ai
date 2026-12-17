package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:recipestudio;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model=" })
@AutoConfigureMockMvc
class RecipeStudioControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired RecipeNutritionService nutrition;
    @Autowired GuestIdentity identity;

    private String session() throws Exception {
        String body = api.perform(post("/api/plan-sessions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).path("token").asText();
    }

    private Map<String, Object> draft(String title, int servings, String ingredient, int grams) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("title", title);
        d.put("intro", "测试用菜谱");
        d.put("cuisine", "家常菜");
        d.put("flavor", "咸鲜");
        d.put("difficulty", "简单");
        d.put("prepMinutes", 5);
        d.put("cookMinutes", 10);
        d.put("servings", servings);
        d.put("tools", List.of("炒锅"));
        d.put("ingredients", List.of(Map.of("name", ingredient, "grams", grams)));
        d.put("steps", List.of("热锅下油，放入食材翻炒。", "炒熟后按口味调味即可。"));
        d.put("source", "AI_GENERATED");
        return d;
    }

    @Test void nutritionIsComputedByBackendAndMissingIsNotZero() throws Exception {
        String body = json.writeValueAsString(Map.of(
                "servings", 2,
                "ingredients", List.of(
                        Map.of("name", "鸡蛋", "grams", 100),
                        Map.of("name", "番茄", "grams", 150),
                        Map.of("name", "神秘食材", "grams", 20))));
        api.perform(post("/api/recipe-studio/nutrition").contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nutrition.partial").value(true))
                .andExpect(jsonPath("$.nutrition.complete").value(false))
                .andExpect(jsonPath("$.nutrition.missing[0]").value("神秘食材"))
                .andExpect(jsonPath("$.nutrition.kcal").value(85))
                .andExpect(jsonPath("$.nutrition.proteinGrams").value(7.0))
                .andExpect(jsonPath("$.nutrition.items[2].known").value(false))
                .andExpect(jsonPath("$.nutrition.items[2].kcal").doesNotExist());

        String scaled = json.writeValueAsString(Map.of(
                "servings", 4, "baseServings", 2,
                "ingredients", List.of(Map.of("name", "鸡蛋", "grams", 100))));
        api.perform(post("/api/recipe-studio/nutrition").contentType("application/json").content(scaled))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients[0].grams").value(200))
                .andExpect(jsonPath("$.nutrition.kcal").value(72));
    }

    @Test void commonIngredientAliasesReuseCatalogNutrition() throws Exception {
        String body = json.writeValueAsString(Map.of(
                "servings", 1,
                "ingredients", List.of(
                        Map.of("name", "西红柿", "grams", 100),
                        Map.of("name", "食用油", "grams", 10),
                        Map.of("name", "生抽", "grams", 10))));
        api.perform(post("/api/recipe-studio/nutrition").contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nutrition.complete").value(false))
                .andExpect(jsonPath("$.nutrition.partial").value(true))
                .andExpect(jsonPath("$.nutrition.items[0].known").value(true))
                .andExpect(jsonPath("$.nutrition.items[1].known").value(false))
                .andExpect(jsonPath("$.nutrition.items[2].known").value(false))
                .andExpect(jsonPath("$.nutrition.kcal").value(18));
    }

    @Test void savedRecipeIsPrivateVersionedAndAppearsInPlan() throws Exception {
        String owner = session(), other = session();
        Map<String, Object> input = draft("番茄虾仁滑蛋", 2, "鸡蛋", 100);
        String body = json.writeValueAsString(input);

        api.perform(post("/api/recipe-studio/recipes").contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());

        JsonNode saved = json.readTree(api.perform(post("/api/recipe-studio/recipes").header("Authorization", owner)
                .contentType("application/json").content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.created").value(true))
                .andExpect(jsonPath("$.version").value(1))
                .andReturn().getResponse().getContentAsString());
        int id = saved.path("id").asInt();

        // 重复保存相同内容不会创建第二条
        api.perform(post("/api/recipe-studio/recipes").header("Authorization", owner)
                .contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.created").value(false));

        // 私人菜谱：其他人读不到，也不会出现在广场/推荐列表
        api.perform(get("/api/recipe-studio/recipes/" + id).header("Authorization", other))
                .andExpect(status().isUnauthorized());
        api.perform(get("/api/recipes/" + id)).andExpect(status().isNotFound());
        api.perform(get("/api/recipes/" + id).header("Authorization", owner)).andExpect(status().isOk());
        String plaza = api.perform(get("/api/plaza/recipes?q=番茄虾仁滑蛋")).andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertFalse(plaza.contains("番茄虾仁滑蛋"), "私人菜谱不应进入公共搜索");

        // 修改食材克数 → 新版本，旧版本快照保持不变
        input.put("ingredients", List.of(Map.of("name", "鸡蛋", "grams", 200)));
        JsonNode updated = json.readTree(api.perform(put("/api/recipe-studio/recipes/" + id).header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(input)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(2))
                .andReturn().getResponse().getContentAsString());
        org.junit.jupiter.api.Assertions.assertEquals(143, updated.path("recipe").path("nutrition").path("kcal").asInt());

        api.perform(get("/api/recipe-studio/recipes/" + id + "/versions/1").header("Authorization", owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients[0].grams").value(100))
                .andExpect(jsonPath("$.nutrition.kcal").value(72));
        api.perform(get("/api/recipe-studio/recipes/" + id + "/versions/2").header("Authorization", owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients[0].grams").value(200))
                .andExpect(jsonPath("$.nutrition.kcal").value(143));

        api.perform(get("/api/recipe-studio/recipes").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        api.perform(get("/api/recipe-studio/recipes").header("Authorization", other))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));

        // 加入计划：不需要再调用 AI，记录当前版本号；其它角色不能加入私人菜谱
        String tomorrow = LocalDate.now().plusDays(1).toString();
        api.perform(post("/api/plans/entries").header("Authorization", other).contentType("application/json")
                .content("{\"recipeId\":" + id + ",\"date\":\"" + tomorrow + "\",\"meal\":\"dinner\",\"servings\":2}"))
                .andExpect(status().isNotFound());
        api.perform(post("/api/plans/entries").header("Authorization", owner).contentType("application/json")
                .content("{\"recipeId\":" + id + ",\"date\":\"" + tomorrow + "\",\"meal\":\"dinner\",\"servings\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipeVersion").value(2));
        api.perform(get("/api/plans/entries").header("Authorization", owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].recipeVersion").value(2));

        // 公开分享需要显式操作，公开后才出现在广场搜索；同名公开菜谱冲突
        api.perform(post("/api/recipe-studio/recipes/" + id + "/share").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PUBLIC"));
        String publicPlaza = api.perform(get("/api/plaza/recipes?q=番茄虾仁滑蛋")).andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertTrue(publicPlaza.contains("番茄虾仁滑蛋"), "公开菜谱应能进入广场搜索");
        api.perform(get("/api/recipes/" + id)).andExpect(status().isOk());

        // 修改已公开的菜谱会自动退回私人，需要重新确认公开
        input.put("steps", List.of("步骤一：准备食材。", "步骤二：炒熟出锅。"));
        api.perform(put("/api/recipe-studio/recipes/" + id).header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(input)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(3))
                .andExpect(jsonPath("$.recipe.status").value("PRIVATE"));
        api.perform(get("/api/recipes/" + id)).andExpect(status().isNotFound());

        // 删除后列表看不到，历史计划记录仍在
        api.perform(delete("/api/recipe-studio/recipes/" + id).header("Authorization", owner)).andExpect(status().isOk());
        api.perform(get("/api/recipe-studio/recipes").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        api.perform(get("/api/plans/entries").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].recipeId").value(id));
    }

    @Test void unknownIngredientIsStoredAndFlaggedAndSharingRequiresReview() throws Exception {
        String owner = session();
        Map<String, Object> input = draft("神秘香草烤鸡", 1, "神秘香草", 30);
        String body = json.writeValueAsString(input);
        JsonNode saved = json.readTree(api.perform(post("/api/recipe-studio/recipes").header("Authorization", owner)
                .contentType("application/json").content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.recipe.nutrition.partial").value(true))
                .andExpect(jsonPath("$.recipe.nutrition.missing[0]").value("神秘香草"))
                .andReturn().getResponse().getContentAsString());
        int id = saved.path("id").asInt();
        // 缺少营养数据不允许公开
        api.perform(post("/api/recipe-studio/recipes/" + id + "/share").header("Authorization", owner))
                .andExpect(status().isUnprocessableEntity());
        // 补上营养数据后改名公开成功，同名公开菜谱第二次公开冲突
        input.put("ingredients", List.of(Map.of("name", "鸡蛋", "grams", 100), Map.of("name", "番茄", "grams", 100)));
        input.put("title", "奶香蒸蛋");
        api.perform(put("/api/recipe-studio/recipes/" + id).header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(input))).andExpect(status().isOk());
        api.perform(post("/api/recipe-studio/recipes/" + id + "/share").header("Authorization", owner))
                .andExpect(status().isOk());
        Map<String, Object> second = draft("奶香蒸蛋", 1, "鸡蛋", 100);
        second.put("ingredients", List.of(Map.of("name", "鸡蛋", "grams", 100), Map.of("name", "番茄", "grams", 100)));
        second.put("steps", List.of("打散鸡蛋并加温水。", "上锅蒸熟。"));
        JsonNode otherSaved = json.readTree(api.perform(post("/api/recipe-studio/recipes").header("Authorization", owner)
                .contentType("application/json").content(json.writeValueAsString(second))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        api.perform(post("/api/recipe-studio/recipes/" + otherSaved.path("id").asInt() + "/share").header("Authorization", owner))
                .andExpect(status().isConflict());
    }

    @Test void aiGenerationFailsClearlyWhenNoKeyConfigured() throws Exception {
        api.perform(post("/api/recipe-studio/generate").contentType("application/json")
                .content("{\"query\":\"番茄牛腩\",\"servings\":2}"))
                .andExpect(status().isServiceUnavailable());
        api.perform(post("/api/recipe-studio/import").contentType("application/json")
                .content("{\"text\":\"番茄牛腩：牛腩500g，番茄2个，炖煮1小时\"}"))
                .andExpect(status().isServiceUnavailable());
        api.perform(post("/api/recipe-studio/import").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test void webRecipeSearchSuppliesSourceAndFactsToGeneratedDraft() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var seenKey = new java.util.concurrent.atomic.AtomicReference<String>();
        var seenPrompt = new java.util.concurrent.atomic.AtomicReference<String>();
        server.createContext("/search", exchange -> {
            seenKey.set(exchange.getRequestHeaders().getFirst("Authorization"));
            byte[] bytes = json.writeValueAsBytes(Map.of("results", List.of(Map.of(
                    "title", "薄荷炸排骨的做法", "url", "https://example.com/mint-ribs",
                    "summary", "薄荷炸排骨以排骨和薄荷为主料，先腌制再炸。", "content", "排骨500克，薄荷一把；炸熟后放薄荷。",
                    "site_name", "示例食谱"))));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.createContext("/chat", exchange -> {
            seenPrompt.set(json.readTree(exchange.getRequestBody()).path("messages").get(1)
                    .path("content").get(0).path("text").asText());
            String recipe = json.writeValueAsString(Map.of("title", "薄荷炸排骨", "servings", 2,
                    "ingredients", List.of(Map.of("name", "排骨", "grams", 500), Map.of("name", "薄荷", "grams", 40)),
                    "steps", List.of("排骨洗净沥干并腌制。", "锅中炸熟排骨，加入薄荷叶短炸后捞出。")));
            byte[] bytes = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", recipe)))));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var controller = new RecipeStudioController(jdbc, json, nutrition, identity,
                    base + "/chat", "test-model", "sk-test-key", base + "/search");
            var draft = controller.generate(new RecipeStudioController.GenerateRequest("薄荷炸排骨", 2, Map.of()));
            org.junit.jupiter.api.Assertions.assertEquals("https://example.com/mint-ribs", draft.sourceUrl());
            org.junit.jupiter.api.Assertions.assertTrue(draft.sourceCredit().contains("示例食谱"));
            org.junit.jupiter.api.Assertions.assertEquals("Bearer sk-test-key", seenKey.get());
            org.junit.jupiter.api.Assertions.assertTrue(seenPrompt.get().contains("排骨500克"));
        } finally { server.stop(0); }
    }
}
