package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:energyv4;MODE=MySQL;DATABASE_TO_LOWER=TRUE")
@AutoConfigureMockMvc
class EnergyControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;

    private String token() throws Exception {
        var response = api.perform(post("/api/plan-sessions")).andExpect(status().isOk()).andReturn();
        return json.readTree(response.getResponse().getContentAsString()).path("token").asText();
    }

    @Test void roleProfilesAndCalculationVersionsRemainIsolated() throws Exception {
        String one = token(), two = token();
        String profile = """
                {"age":30,"heightCm":175,"weightKg":70,"formulaSex":"male",
                 "activityLevel":"INACTIVE","special":"none","goal":"MAINTAIN"}
                """;
        api.perform(get("/api/energy/current").header("Authorization", "Bearer " + one))
                .andExpect(status().isNotFound());
        api.perform(put("/api/energy/profile").header("Authorization", "Bearer " + one)
                .contentType("application/json").content(profile))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.result.tdeeKcal").value(2553));
        api.perform(put("/api/energy/profile").header("Authorization", "Bearer " + one)
                .contentType("application/json").content(profile))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        api.perform(put("/api/energy/profile").header("Authorization", "Bearer " + one)
                .contentType("application/json").content(profile.replace("MAINTAIN", "WEIGHT")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2))
                .andExpect(jsonPath("$.result.targetKcal").value(2298));
        api.perform(get("/api/energy/history").header("Authorization", "Bearer " + one))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        api.perform(get("/api/energy/current").header("Authorization", "Bearer " + two))
                .andExpect(status().isNotFound());
        api.perform(get("/api/energy/current")).andExpect(status().isUnauthorized());
    }
}
