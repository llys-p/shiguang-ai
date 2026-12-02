package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import static cn.shiguang.kitchen.Models.*;

@Component
class SwapAdvisor {
    private final String url, model, key;
    private final ObjectMapper json;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

    SwapAdvisor(@Value("${kitchen.ai.url}") String url, @Value("${kitchen.ai.model}") String model,
                @Value("${kitchen.ai.key}") String key, ObjectMapper json) {
        this.url = url;
        this.model = model;
        this.key = key;
        this.json = json;
    }

    record Choice(Option option, String source) {}

    Choice choose(String title, Line source, List<Option> eligible) {
        var fallback = new Choice(eligible.get(0), "规则建议");
        AiConnection connection = AiConnection.current(url, model, key);
        if (!connection.available()) return fallback;
        var candidates = eligible.stream().map(o -> o.targetId() + "=" + o.name()).toList();
        String prompt = "为" + title + "中的" + source.name() + "选一种替代食材。候选：" + candidates
                + "。只输出所选候选食材的数字编号，不要解释。";
        try {
            var body = Map.of("model", connection.model(), "temperature", 0, "max_tokens", 12,
                    "messages", List.of(Map.of("role", "user", "content", prompt)));
            var request = HttpRequest.newBuilder(URI.create(connection.url())).timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            if (!connection.key().isBlank()) request.header("Authorization", "Bearer " + connection.key());
            var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) return fallback;
            String answer = json.readTree(response.body()).path("choices").path(0)
                    .path("message").path("content").asText().strip();
            for (Option option : eligible)
                if (answer.equals(String.valueOf(option.targetId()))) return new Choice(option, "AI 建议");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | IllegalArgumentException e) {
            // The local catalog remains available when the configured provider cannot answer.
        }
        return fallback;
    }
}
