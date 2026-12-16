package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** V5 工具层的确定性测试：不调用真实模型，不消耗额度。 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:assistant-tools;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
        "kitchen.ai.url=", "kitchen.ai.model="})
@AutoConfigureMockMvc
class AssistantToolsTest {
    @Autowired MockMvc api;
    @Autowired MenuMapper db;
    @Autowired ObjectMapper json;

    private AiWorkbenchController.Context context() {
        return new AiWorkbenchController.Context(2, Set.of(1, 2), Set.of(), Map.of(1, 200, 4, 100), "BALANCE",
                Set.of(2), Set.of(18), null, null, null,
                List.of(new AiWorkbenchController.TodayFood("米饭", "lunch", "STAPLE", 150),
                        new AiWorkbenchController.TodayFood("豆腐", "lunch", "PROTEIN", 100)),
                null, "我", null, "normal", null, null, null,
                List.of(new AiWorkbenchController.Memory("PREFERENCE", "不喜欢香菜", "user_explicit",
                        new java.math.BigDecimal("0.95"), null)));
    }

    @Test void readOnlyToolsValidateArgumentsAndUseOnlySuppliedContext() {
        AssistantTools tools = new AssistantTools(db);
        var context = context();

        var inventory = tools.invoke("get_fridge_inventory", Map.of(), context, 2);
        assertTrue(inventory.ok());
        Map<?, ?> inventoryData = (Map<?, ?>) inventory.data();
        assertEquals(2, ((List<?>) inventoryData.get("items")).size());
        assertTrue(((String) inventoryData.get("summary")).contains("目录食材 2 种"));

        var nutrition = tools.invoke("get_daily_nutrition", Map.of(), context, 2);
        assertTrue(nutrition.ok());
        Map<?, ?> nutritionData = (Map<?, ?>) nutrition.data();
        assertEquals(false, nutritionData.get("kcalComputed"));
        assertEquals(150, ((Map<?, ?>) nutritionData.get("groupTotals")).get("STAPLE"));
        assertEquals(100, ((Map<?, ?>) nutritionData.get("groupTotals")).get("PROTEIN"));

        var profile = tools.invoke("get_user_profile", Map.of(), context, 2);
        assertTrue(profile.ok());
        assertTrue(((Map<?, ?>) profile.data()).get("memories").toString().contains("不喜欢香菜"));

        var search = tools.invoke("search_recipes", Map.of("query", "汤", "limit", 3), context, 2);
        assertTrue(search.ok());
        assertEquals(3, ((List<?>) search.data()).size());

        var details = tools.invoke("get_recipe_details", Map.of("recipeId", 1, "servings", 2), context, 2);
        assertTrue(details.ok());
        assertFalse(((List<?>) ((Map<?, ?>) details.data()).get("steps")).isEmpty());

        var shopping = tools.invoke("create_shopping_list", Map.of("recipeIds", List.of(1, 2), "servings", 2), context, 2);
        assertTrue(shopping.ok());
        Map<?, ?> shoppingData = (Map<?, ?>) shopping.data();
        List<?> items = (List<?>) shoppingData.get("items");
        assertFalse(items.isEmpty());
        for (Object row : items) {
            Map<?, ?> item = (Map<?, ?>) row;
            assertEquals(true, ((Integer) item.get("buyGrams")) > 0);
            assertEquals(Math.max(0, (Integer) item.get("requiredGrams") - (Integer) item.get("stockGrams")), item.get("buyGrams"));
        }

        // 非法参数和未知工具都只返回失败步骤，不抛异常。
        var missingRecipe = tools.invoke("get_recipe_details", Map.of("recipeId", 999999), context, 2);
        assertFalse(missingRecipe.ok());
        assertEquals("菜谱不存在", missingRecipe.error());
        var badArgs = tools.invoke("search_recipes", Map.of("query", "x".repeat(60)), context, 2);
        assertFalse(badArgs.ok());
        var writeTool = tools.invoke("update_inventory", Map.of(), context, 2);
        assertFalse(writeTool.ok());
        assertEquals("不支持的工具", writeTool.error());
        var hugeList = new ArrayList<Integer>();
        for (int i = 1; i <= 7; i++) hugeList.add(i);
        assertFalse(tools.invoke("create_shopping_list", Map.of("recipeIds", hugeList), context, 2).ok());

        // 缺省上下文不能读出任何越权数据。
        var empty = new AiWorkbenchController.Context(1, Set.of(1), Set.of(), Map.of(), null,
                null, null, null, null, null, null, null, null, null, null, null, null);
        var emptyInventory = tools.invoke("get_fridge_inventory", Map.of(), empty, 1);
        assertTrue(emptyInventory.ok());
        assertEquals(0, ((List<?>) ((Map<?, ?>) emptyInventory.data()).get("items")).size());
    }

    @Test void answerIncludesRealToolTraceAndStructuredInventoryBlock() throws Exception {
        api.perform(post("/api/ai/workbench").contentType("application/json").content("""
                {"message":"冰箱里有什么？","context":{"servings":1,"tools":[1],"stockGrams":{"1":300,"4":80}}}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blocks[?(@.type=='tool_activity')]").exists())
                .andExpect(jsonPath("$.blocks[?(@.type=='fridge_inventory')]").exists())
                .andExpect(jsonPath("$.toolCalls[?(@.tool=='get_fridge_inventory')].ok").value(true));
    }

    @Test void modelRequestedReadOnlyToolRunsOnceAndFeedsResultBack() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new AtomicInteger();
        var secondRequestBody = new AtomicReference<String>();
        server.createContext("/chat", exchange -> {
            try (exchange) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                int n = calls.incrementAndGet();
                String answer;
                if (n == 1) {
                    answer = "{\"text\":\"我先核对一下这道菜的食材。\",\"recipeIds\":[],\"toolCalls\":[{\"tool\":\"get_recipe_details\",\"args\":{\"recipeId\":1}}]}";
                } else {
                    secondRequestBody.set(body);
                    answer = "{\"text\":\"已核对这道菜的食材与步骤。\",\"recipeIds\":[]}";
                }
                byte[] bytes = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", answer)))));
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        try {
            var controller = new AiWorkbenchController(db, new PantryMatcher(db), json,
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/chat", "test", "");
            var request = new AiWorkbenchController.Message("看看冰箱", List.of(), context());
            var reply = controller.workbench(request);
            assertEquals("AI", reply.source());
            assertEquals(2, calls.get(), "模型请求工具后只回传一次结果");
            assertTrue(reply.toolCalls().stream().anyMatch(step -> "get_recipe_details".equals(step.tool()) && step.ok()));
            String secondFacts = json.readTree(secondRequestBody.get()).path("messages").get(1).path("content").asText();
            assertTrue(secondFacts.contains("toolResults"));
            assertTrue(secondFacts.contains("get_recipe_details"));
            assertTrue(secondFacts.contains("steps"));
        } finally {
            server.stop(0);
        }
    }

    @Test void toolFailureIsReportedToModelAndNeverClaimedAsSuccess() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new AtomicInteger();
        server.createContext("/chat", exchange -> {
            try (exchange) {
                exchange.getRequestBody().readAllBytes();
                int n = calls.incrementAndGet();
                String answer = n == 1
                        ? "{\"text\":\"我先查一下。\",\"recipeIds\":[],\"toolCalls\":[{\"tool\":\"get_recipe_details\",\"args\":{\"recipeId\":999999}}]}"
                        : "{\"text\":\"没有查到这道菜，可能需要重新确认菜名。\",\"recipeIds\":[]}";
                byte[] bytes = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", answer)))));
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        try {
            var controller = new AiWorkbenchController(db, new PantryMatcher(db), json,
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/chat", "test", "");
            var reply = controller.workbench(new AiWorkbenchController.Message("看看冰箱", List.of(), context()));
            assertEquals("AI", reply.source());
            var failed = reply.toolCalls().stream().filter(step -> "get_recipe_details".equals(step.tool())).findFirst().orElseThrow();
            assertFalse(failed.ok());
            assertEquals("菜谱不存在", failed.error());
        } finally {
            server.stop(0);
        }
    }

    @Test void modelCannotRequestWriteTools() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat", exchange -> {
            try (exchange) {
                exchange.getRequestBody().readAllBytes();
                String answer = "{\"text\":\"我直接改库存。\",\"recipeIds\":[],\"toolCalls\":[{\"tool\":\"update_inventory\",\"args\":{}}]}";
                byte[] bytes = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message", Map.of("content", answer)))));
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        try {
            var controller = new AiWorkbenchController(db, new PantryMatcher(db), json,
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/chat", "test", "");
            var reply = controller.workbench(new AiWorkbenchController.Message("看看冰箱", List.of(), context()));
            assertEquals("RULE_FALLBACK", reply.source(), "不在只读白名单里的工具请求应被模式校验拒绝");
            assertTrue(reply.toolCalls().stream().noneMatch(step -> "update_inventory".equals(step.tool())));
        } finally {
            server.stop(0);
        }
    }
}