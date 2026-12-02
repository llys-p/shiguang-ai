package cn.shiguang.kitchen;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:advice;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model="})
@AutoConfigureMockMvc
class WellnessAdviceTest {
    @Autowired MockMvc api;
    private static final String GROUPS =
            "\"STAPLE\":120,\"VEGETABLE\":0,\"FRUIT\":0,\"PROTEIN\":80,\"DAIRY\":0,\"OTHER\":0";

    private org.springframework.test.web.servlet.ResultActions request(String goal, String condition, String grams) throws Exception {
        String body = "{\"goal\":\"" + goal + "\",\"condition\":\"" + condition
                + "\",\"activityMinutes\":null,\"todayGrams\":{" + grams + "},\"priorDays\":[]}";
        return api.perform(post("/api/wellness/advice").contentType("application/json").content(body));
    }

    @Test void recoveryNeverPrescribesExercise() throws Exception {
        request("RECOVERY", "USUAL", GROUPS).andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("护理提示"))
                .andExpect(jsonPath("$.activity").value(org.hamcrest.Matchers.containsString("医护人员")));
        request("WEIGHT", "RESTRICTED", GROUPS).andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("护理提示"));
    }

    @Test void missingDiaryAndMissingCategoryAreDistinguished() throws Exception {
        request("BALANCE", "USUAL", GROUPS.replace("120", "0").replace("80", "0"))
                .andExpect(jsonPath("$.diet").value(org.hamcrest.Matchers.containsString("先记下")));
        request("FITNESS", "TIRED", GROUPS)
                .andExpect(jsonPath("$.diet").value(org.hamcrest.Matchers.containsString("蔬菜")))
                .andExpect(jsonPath("$.activity").value(org.hamcrest.Matchers.containsString("休息")));
    }

    @Test void invalidCategoryAndFractionAreRejected() throws Exception {
        request("BALANCE", "USUAL", GROUPS.replace("STAPLE", "UNKNOWN"))
                .andExpect(status().isBadRequest());
        request("BALANCE", "USUAL", GROUPS.replace("120", "120.5"))
                .andExpect(status().isBadRequest());
        api.perform(post("/api/wellness/advice").contentType("application/json").content(
                "{\"goal\":\"BALANCE\",\"condition\":\"USUAL\",\"activityMinutes\":1.5,\"todayGrams\":{"
                        + GROUPS + "},\"priorDays\":[]}")).andExpect(status().isBadRequest());
    }
}
