package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:guestplan;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model=" })
@AutoConfigureMockMvc
class GuestPlanControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;

    @Test void wholeMealIsAtomicAndKeepsTheRoleBoundary() throws Exception {
        String owner = session(), other = session(), date = LocalDate.now().plusDays(33).toString();
        String first = "{\"recipeId\":1,\"date\":\"" + date + "\",\"meal\":\"dinner\",\"servings\":2}";
        String second = "{\"recipeId\":4,\"date\":\"" + date + "\",\"meal\":\"dinner\",\"servings\":2}";
        String invalid = "{\"recipeId\":999,\"date\":\"" + date + "\",\"meal\":\"dinner\",\"servings\":2}";
        api.perform(post("/api/plans/entries/batch").header("Authorization", owner)
                .contentType("application/json").content("[" + first + "," + invalid + "]"))
                .andExpect(status().isNotFound());
        String afterRollback = api.perform(get("/api/plans/entries").header("Authorization", owner))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(afterRollback.contains(date));
        api.perform(post("/api/plans/entries/batch").header("Authorization", owner)
                .contentType("application/json").content("[" + first + "," + second + "]"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        api.perform(get("/api/plans/entries").header("Authorization", other))
                .andExpect(jsonPath("$.length()").value(0));
    }

    private String session() throws Exception {
        String body = api.perform(post("/api/plan-sessions")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).path("token").asText();
    }

    @Test void guestIdentityOwnsPlansAndDuplicateDoesNotOverwriteMeal() throws Exception {
        String owner = session(), other = session();
        String tomorrow = LocalDate.now().plusDays(1).toString();
        String first = "{\"recipeId\":1,\"date\":\"" + tomorrow + "\",\"meal\":\"lunch\",\"servings\":2}";
        String second = "{\"recipeId\":4,\"date\":\"" + tomorrow + "\",\"meal\":\"lunch\",\"servings\":2}";
        api.perform(post("/api/plans/entries").contentType("application/json").content(first))
                .andExpect(status().isUnauthorized());
        String id = json.readTree(api.perform(post("/api/plans/entries").header("Authorization", owner)
                .contentType("application/json").content(first)).andExpect(status().isOk())
                .andExpect(jsonPath("$.recipeId").value(1))
                .andReturn().getResponse().getContentAsString()).path("id").asText();
        api.perform(post("/api/plans/entries").header("Authorization", owner)
                .contentType("application/json").content(first)).andExpect(status().isConflict());
        api.perform(post("/api/plans/entries").header("Authorization", owner)
                .contentType("application/json").content(second)).andExpect(status().isOk());
        api.perform(get("/api/plans/entries").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        api.perform(get("/api/plans/entries").header("Authorization", other))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        api.perform(delete("/api/plans/entries/" + id).header("Authorization", other))
                .andExpect(status().isNotFound());
        api.perform(delete("/api/plans/entries/" + id).header("Authorization", owner))
                .andExpect(status().isOk());
        api.perform(get("/api/plans/entries").header("Authorization", owner))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test void rejectsPastDatesUnknownDishesAndInvalidPortions() throws Exception {
        String owner = session();
        String yesterday = LocalDate.now().minusDays(1).toString();
        String tomorrow = LocalDate.now().plusDays(1).toString();
        api.perform(post("/api/plans/entries").header("Authorization", owner).contentType("application/json")
                .content("{\"recipeId\":1,\"date\":\"" + yesterday + "\",\"meal\":\"lunch\",\"servings\":1}"))
                .andExpect(status().isBadRequest());
        api.perform(post("/api/plans/entries").header("Authorization", owner).contentType("application/json")
                .content("{\"recipeId\":999,\"date\":\"" + tomorrow + "\",\"meal\":\"lunch\",\"servings\":1}"))
                .andExpect(status().isNotFound());
        api.perform(post("/api/plans/entries").header("Authorization", owner).contentType("application/json")
                .content("{\"recipeId\":1,\"date\":\"" + tomorrow + "\",\"meal\":\"snack\",\"servings\":0}"))
                .andExpect(status().isBadRequest());
    }

    @Test void planHistoryCanBePagedWithoutLosingOlderOrOtherRoleEntries() throws Exception {
        String owner = session(), other = session();
        for (int day = 1; day <= 3; day++) {
            String body = "{\"recipeId\":1,\"date\":\"" + LocalDate.now().plusDays(day)
                    + "\",\"meal\":\"lunch\",\"servings\":1}";
            api.perform(post("/api/plans/entries").header("Authorization", owner)
                    .contentType("application/json").content(body)).andExpect(status().isOk());
        }
        api.perform(get("/api/plans/entries").header("Authorization", owner)
                .param("page", "1").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        api.perform(get("/api/plans/entries").header("Authorization", owner)
                .param("page", "2").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].date").value(LocalDate.now().plusDays(3).toString()));
        api.perform(get("/api/plans/entries").header("Authorization", other)
                .param("page", "2").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        api.perform(get("/api/plans/entries").header("Authorization", owner).param("size", "0"))
                .andExpect(status().isBadRequest());
    }
}
