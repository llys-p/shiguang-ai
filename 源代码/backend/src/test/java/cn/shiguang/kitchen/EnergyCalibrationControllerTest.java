package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.IntToDoubleFunction;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:calibrationv42;MODE=MySQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureMockMvc
class EnergyCalibrationControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;
    private final LocalDate today = LocalDate.now(ZoneId.of("Asia/Shanghai"));

    private String token() throws Exception {
        return json.readTree(api.perform(post("/api/plan-sessions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).path("token").asText();
    }
    private void profile(String token, String goal) throws Exception {
        api.perform(put("/api/energy/profile").header("Authorization", "Bearer " + token)
                .contentType("application/json").content("""
                {"age":30,"heightCm":170,"weightKg":70,"formulaSex":"male",
                 "activityLevel":"LOW_ACTIVE","special":"none","goal":"%s",
                 "strengthTraining":true,"workoutsPerWeek":3}
                """.formatted(goal))).andExpect(status().isOk());
    }
    private List<Map<String, Object>> foods() {
        return List.of(Map.of("name", "鸡蛋", "grams", 300), Map.of("name", "大米", "grams", 300),
                Map.of("name", "鸡胸肉", "grams", 400), Map.of("name", "花生", "grams", 100));
    }
    private Map<String, Object> request(IntToDoubleFunction weight, boolean full) {
        List<Map<String, Object>> days = new ArrayList<>();
        for (int i = 0; i < 28; i++) {
            Map<String, Object> day = new LinkedHashMap<>();
            day.put("date", today.minusDays(27 - i).toString());
            day.put("weightKg", weight.applyAsDouble(i));
            day.put("activityMinutes", 30);
            day.put("steps", 8000);
            day.put("trainingKind", "STRENGTH");
            day.put("trainingCompleted", true);
            day.put("foodLogComplete", full);
            day.put("foods", full ? foods() : List.of());
            days.add(day);
        }
        return Map.of("endDate", today.toString(), "days", days,
                "plan", Map.of("planned", 28, "completed", 28), "eatingDisorderRisk", false);
    }
    private JsonNode review(String token, Object body) throws Exception {
        return json.readTree(api.perform(post("/api/energy/calibrations/review")
                .header("Authorization", "Bearer " + token).contentType("application/json")
                .content(json.writeValueAsString(body))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    @Test void reviewThenAcceptKeepsOriginalTdeeAndVersionsPerRole() throws Exception {
        String one = token(), two = token(); profile(one, "WEIGHT"); profile(two, "WEIGHT");
        var input = request(i -> 70, true);
        JsonNode result = review(one, input);
        assertEquals("PROPOSED", result.path("status").asText());
        assertEquals(28, result.path("quality").path("nutritionCoveredDays").asInt());
        assertEquals(-100, result.path("deltaKcal").asInt());
        assertTrue(result.path("exploratoryTdeeLow").asInt() < result.path("exploratoryTdeeHigh").asInt());
        assertEquals(result.path("currentPredictedTdee"), result.path("originalPredictedTdee"));
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        String id = result.path("id").asText();
        api.perform(post("/api/energy/calibrations/" + id + "/decision")
                .header("Authorization", "Bearer " + one).contentType("application/json")
                .content(json.writeValueAsString(Map.of("action", "ACCEPT", "currentInput", input))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.action").value("ACCEPT"));
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.deltaKcal").value(-100))
                .andExpect(jsonPath("$.result.targetKcal").value(result.path("proposedTarget").asInt()));
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + two))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        api.perform(get("/api/energy/calibrations/history").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].decision").value("ACCEPT"));
        api.perform(post("/api/energy/calibrations/reset").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$.action").value("RESET"));
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
    }

    @Test void sparseAndPlannedOnlyRecordsNeverBecomeFullIntake() throws Exception {
        String token = token(); profile(token, "WEIGHT");
        JsonNode result = review(token, request(i -> 70, false));
        assertEquals("INSUFFICIENT", result.path("status").asText());
        assertEquals(0, result.path("quality").path("nutritionCoveredDays").asInt());
        assertTrue(result.path("proposedTarget").isNull());
        assertTrue(result.path("quality").path("gaps").toString().contains("营养可核算"));
    }

    @Test void duplicateDatesAndChangedRecordsBlockConfirmation() throws Exception {
        String token = token(); profile(token, "WEIGHT");
        var input = request(i -> 70, true);
        JsonNode result = review(token, input);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> days = (List<Map<String, Object>>) input.get("days");
        Map<String, Object> duplicate = new LinkedHashMap<>(input);
        List<Map<String, Object>> repeated = new ArrayList<>(days);
        repeated.set(1, repeated.get(0)); duplicate.put("days", repeated);
        api.perform(post("/api/energy/calibrations/review").header("Authorization", "Bearer " + token)
                .contentType("application/json").content(json.writeValueAsString(duplicate)))
                .andExpect(status().isBadRequest());
        Map<String, Object> edited = new LinkedHashMap<>(input);
        List<Map<String, Object>> changed = new ArrayList<>(days);
        Map<String, Object> changedDay = new LinkedHashMap<>(changed.get(5));
        changedDay.put("weightKg", 70.2); changed.set(5, changedDay); edited.put("days", changed);
        api.perform(post("/api/energy/calibrations/" + result.path("id").asText() + "/decision")
                .header("Authorization", "Bearer " + token).contentType("application/json")
                .content(json.writeValueAsString(Map.of("action", "ACCEPT", "currentInput", edited))))
                .andExpect(status().isConflict());
    }

    @Test void outlierAndActivityShiftStopAdjustment() throws Exception {
        String token = token(); profile(token, "WEIGHT");
        assertEquals("INSUFFICIENT", review(token, request(i -> i == 14 ? 78 : 70, true)).path("status").asText());
        var input = request(i -> 70, true);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> days = (List<Map<String, Object>>) input.get("days");
        List<Map<String, Object>> shifted = new ArrayList<>(days);
        for (int i = 21; i < 28; i++) {
            var changed = new LinkedHashMap<>(shifted.get(i));
            changed.put("activityMinutes", 120); shifted.set(i, changed);
        }
        Map<String, Object> body = new LinkedHashMap<>(input); body.put("days", shifted);
        assertEquals("INSUFFICIENT", review(token, body).path("status").asText());
        Map<String, Object> stepBody = new LinkedHashMap<>(input);
        List<Map<String, Object>> stepShift = new ArrayList<>(days);
        for (int i = 21; i < 28; i++) {
            var changed = new LinkedHashMap<>(stepShift.get(i));
            changed.put("steps", 16000); stepShift.set(i, changed);
        }
        stepBody.put("days", stepShift);
        JsonNode stepReview = review(token, stepBody);
        assertEquals("INSUFFICIENT", stepReview.path("status").asText());
        assertTrue(stepReview.path("quality").path("gaps").toString().contains("步数变化较大"));
    }

    @Test void goalRulesKeepNormalLossAndStableMaintenanceUnchanged() throws Exception {
        String loss = token(); profile(loss, "WEIGHT");
        assertEquals("NO_CHANGE", review(loss, request(i -> 70 - i * .04, true)).path("status").asText());
        String maintain = token(); profile(maintain, "MAINTAIN");
        assertEquals("NO_CHANGE", review(maintain, request(i -> 70, true)).path("status").asText());
    }

    @Test void fastLossAndSlowGainReceiveOppositeSmallSuggestions() throws Exception {
        String loss = token(); profile(loss, "WEIGHT");
        JsonNode fast = review(loss, request(i -> 70 - i * .10, true));
        assertEquals("PROPOSED", fast.path("status").asText());
        assertEquals(100, fast.path("deltaKcal").asInt());
        String gain = token(); profile(gain, "FITNESS");
        JsonNode slow = review(gain, request(i -> 70, true));
        assertEquals("PROPOSED", slow.path("status").asText());
        assertEquals(100, slow.path("deltaKcal").asInt());
    }

    @Test void rejectAndDeferDoNotChangeTarget() throws Exception {
        String reject = token(); profile(reject, "WEIGHT");
        var input = request(i -> 70, true); String id = review(reject, input).path("id").asText();
        api.perform(post("/api/energy/calibrations/" + id + "/decision")
                .header("Authorization", "Bearer " + reject).contentType("application/json")
                .content("{\"action\":\"REJECT\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.confirmedTarget").doesNotExist());
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + reject))
                .andExpect(jsonPath("$.active").value(false));
        String defer = token(); profile(defer, "WEIGHT"); id = review(defer, input).path("id").asText();
        api.perform(post("/api/energy/calibrations/" + id + "/decision")
                .header("Authorization", "Bearer " + defer).contentType("application/json")
                .content("{\"action\":\"DEFER\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.action").value("DEFER"));
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + defer))
                .andExpect(jsonPath("$.active").value(false));
    }

    @Test void staleSuggestionCannotOverwriteMoreRecentConfirmedTarget() throws Exception {
        String token = token(); profile(token, "WEIGHT");
        var flatInput = request(i -> 70, true);
        var lossInput = request(i -> 70 - i * .10, true);
        JsonNode earlier = review(token, flatInput);
        JsonNode later = review(token, lossInput);
        for (JsonNode suggestion : List.of(earlier, later)) {
            assertEquals("PROPOSED", suggestion.path("status").asText());
        }
        api.perform(post("/api/energy/calibrations/" + earlier.path("id").asText() + "/decision")
                .header("Authorization", "Bearer " + token).contentType("application/json")
                .content(json.writeValueAsString(Map.of("action", "ACCEPT", "currentInput", flatInput))))
                .andExpect(status().isOk());
        api.perform(post("/api/energy/calibrations/" + later.path("id").asText() + "/decision")
                .header("Authorization", "Bearer " + token).contentType("application/json")
                .content(json.writeValueAsString(Map.of("action", "ACCEPT", "currentInput", lossInput))))
                .andExpect(status().isConflict());
        api.perform(get("/api/energy/calibrations/current").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.confirmedTarget").value(earlier.path("proposedTarget").asInt()));
    }

    @Test void fitnessNeedsStrengthRecordsAndHealthyGoalDoesNotChangeCalories() throws Exception {
        String fitness = token(); profile(fitness, "FITNESS");
        var withoutTraining = request(i -> 70, true);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) withoutTraining.get("days");
        List<Map<String, Object>> restDays = new ArrayList<>();
        for (var row : rows) {
            var changed = new LinkedHashMap<>(row);
            changed.put("trainingKind", "REST"); changed.put("trainingCompleted", false);
            restDays.add(changed);
        }
        Map<String, Object> noTraining = new LinkedHashMap<>(withoutTraining); noTraining.put("days", restDays);
        assertEquals("NO_CHANGE", review(fitness, noTraining).path("status").asText());
        String healthy = token(); profile(healthy, "BALANCE");
        assertEquals("NO_CHANGE", review(healthy, request(i -> 70 - i * .10, true)).path("status").asText());
    }

    @Test void anotherRoleCannotReadOrDecideReview() throws Exception {
        String owner = token(), other = token(); profile(owner, "WEIGHT"); profile(other, "WEIGHT");
        JsonNode result = review(owner, request(i -> 70, true));
        api.perform(post("/api/energy/calibrations/" + result.path("id").asText() + "/decision")
                .header("Authorization", "Bearer " + other).contentType("application/json")
                .content("{\"action\":\"ACCEPT\"}"))
                .andExpect(status().isNotFound());
        api.perform(get("/api/energy/calibrations/history").header("Authorization", "Bearer " + other))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }
}
