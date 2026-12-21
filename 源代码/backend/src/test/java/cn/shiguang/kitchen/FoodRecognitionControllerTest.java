package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.ServerSocket;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;

/** 拍照识别只产出“草案”，因此这里只验证解析、体积与失败降级，不涉及任何写库行为。 */
class FoodRecognitionControllerTest {
    private final ObjectMapper json = new ObjectMapper();
    private static final String PIXEL = "data:image/png;base64," + "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8"
            .repeat(4);

    private FoodRecognitionController controller(String url) {
        return new FoodRecognitionController(json, url, "deepseek-flash", "");
    }

    @Test void returnsDraftWithoutWritingAnything() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var sent = new AtomicReference<String>();
        var answer = new AtomicReference<>("""
                {"foods":[{"name":"番茄炒蛋","grams":220,"group":"PROTEIN","confidence":0.72},
                          {"name":"米饭","grams":150,"group":"STAPLE","confidence":0.8}],
                 "note":"两样食物，重量为估算"}
                """);
        server.createContext("/chat", exchange -> {
            try (exchange) {
                sent.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                byte[] payload = json.writeValueAsBytes(Map.of("choices",
                        List.of(Map.of("message", Map.of("content", answer.get())))));
                exchange.sendResponseHeaders(200, payload.length);
                exchange.getResponseBody().write(payload);
            }
        });
        server.start();
        try {
            var result = controller("http://127.0.0.1:" + server.getAddress().getPort() + "/chat")
                    .recognize(new FoodRecognitionController.Request(PIXEL, "lunch", null));
            assertEquals(2, result.foods().size());
            assertEquals("番茄炒蛋", result.foods().get(0).name());
            assertEquals(220, result.foods().get(0).grams());
            assertEquals("STAPLE", result.foods().get(1).group());
            assertTrue(result.estimated(), "AI 识别结果必须标记为估算");
            assertEquals("AI_ESTIMATE", result.source());
            assertTrue(sent.get().contains("image_url"), "应把图片作为多模态输入发送");
            assertTrue(sent.get().contains("data:image/png;base64"));
            assertTrue(sent.get().contains("json_object"), "应要求模型返回 JSON");
        } finally {
            server.stop(0);
        }
    }

    @Test void dropsInventedFieldsAndInvalidAmounts() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var answer = new AtomicReference<>("""
                ```json
                {"foods":[{"name":"","grams":100,"group":"STAPLE","confidence":0.1},
                          {"name":"豆浆","grams":0,"group":"DAIRY"},
                          {"name":"油条","grams":80,"group":"UNKNOWN","confidence":3},
                          {"name":"鸡蛋","grams":50,"group":"PROTEIN","confidence":0.6}],
                 "note":"早餐"}
                ```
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
            var result = controller("http://127.0.0.1:" + server.getAddress().getPort() + "/chat")
                    .recognize(new FoodRecognitionController.Request(PIXEL, null, null));
            assertEquals(2, result.foods().size(), "只保留名称与克数都合法的条目");
            assertEquals("OTHER", result.foods().get(0).group(), "未知类别回退为其他");
            assertEquals(1.0, result.foods().get(0).confidence(), "置信度必须截断到 0~1");
            assertEquals("鸡蛋", result.foods().get(1).name());
        } finally {
            server.stop(0);
        }
    }

    @Test void pantryPhotoKeepsUnknownWeightForUserConfirmation() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var sent = new AtomicReference<String>();
        server.createContext("/chat", exchange -> {
            try (exchange) {
                sent.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                byte[] payload = json.writeValueAsBytes(Map.of("choices", List.of(Map.of("message",
                        Map.of("content", "{\"foods\":[{\"name\":\"西兰花\",\"grams\":0,\"group\":\"VEGETABLE\",\"confidence\":0.8}],\"note\":\"请补重量\"}")))));
                exchange.sendResponseHeaders(200, payload.length);
                exchange.getResponseBody().write(payload);
            }
        });
        server.start();
        try {
            var result = controller("http://127.0.0.1:" + server.getAddress().getPort() + "/chat")
                    .recognize(new FoodRecognitionController.Request(PIXEL, null, null, "PANTRY"));
            assertEquals(1, result.foods().size());
            assertEquals(0, result.foods().get(0).grams());
            assertTrue(sent.get().contains("冰箱或食材照片"));
            assertFalse(sent.get().contains("一道菜由多种食材组成时"));
        } finally { server.stop(0); }
    }

    @Test void recoversBlankOrTruncatedAnswersButNeverRetriesRefusals() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var requests = new java.util.concurrent.CopyOnWriteArrayList<com.fasterxml.jackson.databind.JsonNode>();
        var finish = new AtomicReference<>("stop");
        server.createContext("/chat", exchange -> {
            try (exchange) {
                requests.add(json.readTree(exchange.getRequestBody()));
                String answer = requests.size() == 2 && finish.get().equals("stop")
                        ? "{\"foods\":[{\"name\":\"鸡蛋\",\"grams\":0}]}" : "   ";
                byte[] bytes = json.writeValueAsBytes(Map.of("choices", List.of(Map.of(
                        "finish_reason", finish.get(), "message", Map.of("content", answer, "reasoning_content", "ignored")))));
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            }
        });
        server.start();
        try {
            var service = controller("http://127.0.0.1:" + server.getAddress().getPort() + "/chat");
            var request = new FoodRecognitionController.Request(PIXEL, null, null, "PANTRY");
            assertEquals("鸡蛋", service.recognize(request).foods().get(0).name());
            assertEquals("disabled", requests.get(0).at("/thinking/type").asText());
            assertFalse(requests.get(1).has("response_format"));
            assertEquals(PIXEL, requests.get(1).at("/messages/1/content/1/image_url/url").asText());
            requests.clear();
            finish.set("length");
            assertThrows(ResponseStatusException.class, () -> service.recognize(request));
            assertEquals(2, requests.size());
            requests.clear();
            finish.set("content_filter");
            assertEquals(422, assertThrows(ResponseStatusException.class, () -> service.recognize(request)).getStatusCode().value());
            assertEquals(1, requests.size());
        } finally { server.stop(0); }
    }

    @Test void rejectsBadImageAndMissingModel() {
        var controller = controller("");
        var bad = assertThrows(ResponseStatusException.class,
                () -> controller.recognize(new FoodRecognitionController.Request("不是图片", null, null)));
        assertEquals(HttpStatus.BAD_REQUEST, bad.getStatusCode());
        var huge = assertThrows(ResponseStatusException.class,
                () -> controller.recognize(new FoodRecognitionController.Request(
                        "data:image/png;base64," + "A".repeat(6_000_000), null, null)));
        assertEquals(HttpStatus.BAD_REQUEST, huge.getStatusCode());
        var noModel = assertThrows(ResponseStatusException.class,
                () -> controller.recognize(new FoodRecognitionController.Request(PIXEL, null, null)));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, noModel.getStatusCode());
    }

    @Test void upstreamFailureDegradesToGatewayError() throws Exception {
        int port;
        try (ServerSocket socket = new ServerSocket(0)) {
            port = socket.getLocalPort();
        }
        var controller = controller("http://127.0.0.1:" + port + "/chat");
        var failure = assertThrows(ResponseStatusException.class,
                () -> controller.recognize(new FoodRecognitionController.Request(PIXEL, null, null)));
        assertEquals(HttpStatus.BAD_GATEWAY, failure.getStatusCode());
    }
}
