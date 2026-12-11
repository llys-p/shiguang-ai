package cn.shiguang.kitchen;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Stores user-confirmed versions under the existing per-role guest identity. */
@RestController
@RequestMapping("/api/energy")
class EnergyController {
    record Snapshot(int version, EnergyCalculationService.Input profile,
                    EnergyCalculationService.Result result) {}

    private final EnergyCalculationService calculation;
    private final GuestIdentity identity;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    EnergyController(EnergyCalculationService calculation, GuestIdentity identity,
                     JdbcTemplate jdbc, ObjectMapper json) {
        this.calculation = calculation; this.identity = identity; this.jdbc = jdbc; this.json = json;
    }

    @PostMapping("/estimate")
    EnergyCalculationService.Result estimate(@RequestBody EnergyCalculationService.Input input) {
        try { return calculation.calculate(input); }
        catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, invalid.getMessage());
        }
    }

    @PutMapping("/profile")
    @Transactional
    Snapshot save(@RequestHeader(value = "Authorization", required = false) String authorization,
                  @RequestBody EnergyCalculationService.Input input) {
        String owner = identity.owner(authorization);
        EnergyCalculationService.Result result = estimate(input);
        String profileJson = write(input), resultJson = write(result);
        List<Snapshot> previous = jdbc.query("""
                SELECT version_no, profile_json, result_json FROM guest_energy_profile
                WHERE token_hash=? FOR UPDATE
                """, (rs, row) -> decode(rs.getInt("version_no"), rs.getString("profile_json"),
                rs.getString("result_json")), owner);
        if (!previous.isEmpty() && write(previous.get(0).profile()).equals(profileJson)) return previous.get(0);
        int version = previous.isEmpty() ? 1 : previous.get(0).version() + 1;
        if (previous.isEmpty()) jdbc.update("""
                INSERT INTO guest_energy_profile(token_hash, version_no, profile_json, result_json)
                VALUES(?,?,?,?)
                """, owner, version, profileJson, resultJson);
        else jdbc.update("""
                UPDATE guest_energy_profile SET version_no=?, profile_json=?, result_json=?, updated_at=CURRENT_TIMESTAMP
                WHERE token_hash=?
                """, version, profileJson, resultJson, owner);
        jdbc.update("""
                INSERT INTO guest_energy_history(id, token_hash, version_no, profile_json, result_json)
                VALUES(?,?,?,?,?)
                """, UUID.randomUUID().toString(), owner, version, profileJson, resultJson);
        return new Snapshot(version, input, result);
    }

    @GetMapping("/current")
    Snapshot current(@RequestHeader(value = "Authorization", required = false) String authorization) {
        List<Snapshot> rows = jdbc.query("""
                SELECT version_no, profile_json, result_json FROM guest_energy_profile WHERE token_hash=?
                """, (rs, row) -> decode(rs.getInt("version_no"), rs.getString("profile_json"),
                rs.getString("result_json")), identity.owner(authorization));
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "尚未保存身体与目标资料");
        return rows.get(0);
    }

    @GetMapping("/history")
    List<Snapshot> history(@RequestHeader(value = "Authorization", required = false) String authorization) {
        return jdbc.query("""
                SELECT version_no, profile_json, result_json FROM guest_energy_history
                WHERE token_hash=? ORDER BY version_no DESC LIMIT 50
                """, (rs, row) -> decode(rs.getInt("version_no"), rs.getString("profile_json"),
                rs.getString("result_json")), identity.owner(authorization));
    }

    private Snapshot decode(int version, String profile, String result) {
        try { return new Snapshot(version, json.readValue(profile, EnergyCalculationService.Input.class),
                json.readValue(result, EnergyCalculationService.Result.class)); }
        catch (JsonProcessingException corrupt) { throw new IllegalStateException("能量档案快照损坏", corrupt); }
    }
    private String write(Object value) {
        try { return json.writeValueAsString(value); }
        catch (JsonProcessingException impossible) { throw new IllegalStateException("能量档案无法序列化", impossible); }
    }
}
