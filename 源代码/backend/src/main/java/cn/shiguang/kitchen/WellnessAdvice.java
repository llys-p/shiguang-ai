package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/wellness")
class WellnessAdvice {
    enum Goal { BALANCE, FITNESS, WEIGHT, MAINTAIN, RECOVERY }
    enum Condition { USUAL, TIRED, RESTRICTED, UNRECORDED }
    private static final Set<String> GROUPS = Set.of("STAPLE", "VEGETABLE", "FRUIT", "PROTEIN", "DAIRY", "OTHER");

    record Input(@NotNull Goal goal, @NotNull Condition condition,
                 BigDecimal activityMinutes,
                 @NotNull Map<String, BigDecimal> todayGrams,
                 @NotNull @Size(max = 6) List<Map<String, BigDecimal>> priorDays) {}
    record Advice(String source, String summary, String diet, String activity) {}
    private final String url, model, key;
    private final ObjectMapper json;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

    WellnessAdvice(@Value("${kitchen.ai.url}") String url, @Value("${kitchen.ai.model}") String model,
                   @Value("${kitchen.ai.key}") String key, ObjectMapper json) {
        this.url = url;
        this.model = model;
        this.key = key;
        this.json = json;
    }

    private static void checkGroups(Map<String, BigDecimal> groups) {
        if (!groups.keySet().equals(GROUPS) || groups.values().stream()
                .anyMatch(value -> value == null || value.signum() < 0
                        || value.compareTo(BigDecimal.valueOf(50000)) > 0
                        || value.stripTrailingZeros().scale() > 0))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "食物类别或克数无效");
    }

    @PostMapping("/advice")
    Advice advise(@Valid @RequestBody Input input) {
        checkGroups(input.todayGrams());
        input.priorDays().forEach(WellnessAdvice::checkGroups);
        if (input.activityMinutes() != null && (input.activityMinutes().signum() < 0
                || input.activityMinutes().compareTo(BigDecimal.valueOf(1440)) > 0
                || input.activityMinutes().stripTrailingZeros().scale() > 0))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "活动分钟数无效");
        if (input.goal() == Goal.RECOVERY || input.condition() == Condition.RESTRICTED) {
            return new Advice("护理提示", "已记录身体恢复或活动受限。",
                    "按照医护人员给你的饮食、质地和进食要求安排下一餐，并与照护人员核对。",
                    "按医护人员给出的活动范围和康复安排执行。身体不适时联系照护团队。");
        }
        Map<String, BigDecimal> today = input.todayGrams();
        long todayTotal = today.values().stream().mapToLong(BigDecimal::longValueExact).sum();
        long previousLogged = input.priorDays().stream()
                .filter(day -> day.values().stream().mapToLong(BigDecimal::longValueExact).sum() > 0).count();
        if (todayTotal == 0) {
            return new Advice("规则建议", "今天还没有饮食记录，近六天有 " + previousLogged + " 天记录。",
                    "先记下实际吃过的食物，再观察下一餐是否包含多种食物类别。",
                    "请先记录今天的身体状态和实际活动，再决定适合自己的活动。");
        }
        var choices = new ArrayList<String>();
        for (String group : List.of("VEGETABLE", "PROTEIN", "FRUIT"))
            if (today.get(group).signum() == 0) choices.add(group);
        if (choices.isEmpty()) choices.add("VARIETY");
        String focus = choices.get(0);
        String diet = switch (focus) {
            case "VEGETABLE" -> "今天尚未记录蔬菜。下一餐可以考虑搭配适合自己的蔬菜。";
            case "PROTEIN" -> "今天尚未记录蛋白质类食物。下一餐可以考虑加入适合自己的豆类、蛋或其他蛋白质来源。";
            case "FRUIT" -> "今天尚未记录水果。可结合实际食欲和饮食要求安排水果。";
            default -> "今天已记录多种食物类别，下一餐继续关注食物多样性。";
        };
        String activity = input.condition() == Condition.TIRED
                ? "今天记录了疲劳感，优先休息，活动以身体舒适为限。"
                : input.activityMinutes() == null
                    ? "先记录已完成的活动；感觉良好时可以从短时间轻松步行开始。"
                    : input.activityMinutes().signum() > 0
                        ? "今天已记录 " + input.activityMinutes() + " 分钟活动。按身体感受安排休息或轻松活动。"
                        : "今天尚未记录活动。感觉良好时可以从短时间轻松步行开始。";
        String summary = "今天记录了 " + todayTotal + " 克食物，近六天有 " + previousLogged + " 天记录。"
                + (input.goal() == Goal.WEIGHT ? "目标是体重管理。" : input.goal() == Goal.FITNESS ? "目标是健身训练。" : "");
        String modelChoice = choose(input, choices);
        if (modelChoice != null) {
            diet = switch (modelChoice) {
                case "VEGETABLE" -> "今天尚未记录蔬菜。下一餐可以考虑搭配适合自己的蔬菜。";
                case "PROTEIN" -> "今天尚未记录蛋白质类食物。下一餐可以考虑加入适合自己的豆类、蛋或其他蛋白质来源。";
                case "FRUIT" -> "今天尚未记录水果。可结合实际食欲和饮食要求安排水果。";
                default -> "今天已记录多种食物类别，下一餐继续关注食物多样性。";
            };
            return new Advice("AI 建议", summary, diet, activity);
        }
        return new Advice("规则建议", summary, diet, activity);
    }

    private String choose(Input input, List<String> allowed) {
        AiConnection connection = AiConnection.current(url, model, key);
        if (!connection.available() || allowed.size() < 2) return null;
        String prompt = "你为健康成年人从已验证的饮食建议中选编号。目标=" + input.goal()
                + "，状态=" + input.condition() + "，今日活动分钟=" + input.activityMinutes()
                + "，今日食物类别克数=" + input.todayGrams() + "，过去六日类别克数=" + input.priorDays()
                + "。只能从这些建议编号中选一个最适合下一餐的：" + allowed + "。只输出编号。";
        try {
            var body = Map.of("model", connection.model(), "temperature", 0, "max_tokens", 12,
                    "messages", List.of(Map.of("role", "user", "content", prompt)));
            var request = HttpRequest.newBuilder(URI.create(connection.url())).timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            if (!connection.key().isBlank()) request.header("Authorization", "Bearer " + connection.key());
            var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) return null;
            String answer = json.readTree(response.body()).path("choices").path(0)
                    .path("message").path("content").asText().strip();
            return allowed.contains(answer) ? answer : null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception e) {
            return null;
        }
    }
}
