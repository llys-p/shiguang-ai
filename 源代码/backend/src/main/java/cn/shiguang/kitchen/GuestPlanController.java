package cn.shiguang.kitchen;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** A private guest plan boundary until the app has account login and recovery. */
@RestController
@RequestMapping("/api")
class GuestPlanController {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final MenuMapper recipes;

    GuestPlanController(JdbcTemplate jdbc, MenuMapper recipes) {
        this.jdbc = jdbc;
        this.recipes = recipes;
    }

    record Session(String token) {}
    record Add(@Positive int recipeId, @NotNull LocalDate date,
               @NotBlank @Pattern(regexp = "breakfast|lunch|dinner") String meal,
               @Min(1) @Max(12) int servings) {}
    record Entry(String id, int recipeId, LocalDate date, String meal, int servings, Integer recipeVersion) {}

    @PostMapping("/plan-sessions")
    @Transactional
    Session issueSession() {
        byte[] secret = new byte[32];
        RANDOM.nextBytes(secret);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        jdbc.update("INSERT INTO plan_guest (token_hash) VALUES (?)", digest(token));
        return new Session(token);
    }

    @GetMapping("/plans/entries")
    List<Entry> list(@RequestHeader(value = "Authorization", required = false) String authorization,
                     @RequestParam(defaultValue = "1") @Min(1) @Max(1000) int page,
                     @RequestParam(defaultValue = "100") @Min(1) @Max(500) int size) {
        String owner = owner(authorization);
        return jdbc.query("""
                SELECT id, recipe_id, planned_date, meal, servings, recipe_version FROM plan_guest_entry
                WHERE token_hash=? ORDER BY planned_date, meal, created_at, id LIMIT ? OFFSET ?
                """, (rs, row) -> new Entry(rs.getString("id"), rs.getInt("recipe_id"),
                rs.getDate("planned_date").toLocalDate(), rs.getString("meal"), rs.getInt("servings"),
                (Integer) rs.getObject("recipe_version", Integer.class)),
                owner, size, (page - 1) * size);
    }

    @PostMapping("/plans/entries")
    @Transactional
    Entry add(@RequestHeader(value = "Authorization", required = false) String authorization,
              @Valid @RequestBody Add request) {
        String owner = owner(authorization);
        if (request.date().isBefore(LocalDate.now()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "只能安排今天或未来日期");
        if (recipes.dish(request.recipeId()) == null)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱不存在");
        List<Map<String, Object>> access = jdbc.queryForList(
                "SELECT source, status, owner_hash FROM recipe WHERE id=? AND deleted_at IS NULL", request.recipeId());
        if (access.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱不存在");
        String recipeSource = String.valueOf(access.get(0).get("source"));
        String status = String.valueOf(access.get(0).get("status"));
        if (!"SYSTEM".equals(recipeSource) && !"PUBLIC".equals(status)
                && !owner.equals(access.get(0).get("owner_hash")))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱不存在");
        Integer currentVersion = jdbc.queryForObject(
                "SELECT current_version FROM recipe WHERE id=? AND deleted_at IS NULL",
                Integer.class, request.recipeId());
        Entry entry = new Entry(UUID.randomUUID().toString(), request.recipeId(), request.date(),
                request.meal(), request.servings(), currentVersion);
        try {
            jdbc.update("""
                    INSERT INTO plan_guest_entry (id, token_hash, recipe_id, planned_date, meal, servings, recipe_version)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, entry.id(), owner, entry.recipeId(), java.sql.Date.valueOf(entry.date()),
                    entry.meal(), entry.servings(), entry.recipeVersion());
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "这道菜已经安排在该餐次");
        }
        return entry;
    }

    /** A meal's dishes are committed together; any invalid dish rolls back the whole meal. */
    @PostMapping("/plans/entries/batch")
    @Transactional
    List<Entry> addBatch(@RequestHeader(value = "Authorization", required = false) String authorization,
                         @Valid @RequestBody List<@Valid Add> requests) {
        if (requests == null || requests.size() < 2 || requests.size() > 6)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "一餐请选择 2～6 道菜");
        Add first = requests.get(0);
        if (requests.stream().anyMatch(item -> item == null || !item.date().equals(first.date())
                || !item.meal().equals(first.meal()) || item.servings() != first.servings()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "整餐菜谱须使用相同日期、餐次和人数");
        if (requests.stream().map(Add::recipeId).distinct().count() != requests.size())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "整餐不能包含重复菜谱");
        return requests.stream().map(item -> add(authorization, item)).toList();
    }

    @DeleteMapping("/plans/entries/{id}")
    @Transactional
    void remove(@RequestHeader(value = "Authorization", required = false) String authorization,
                @PathVariable String id) {
        if (jdbc.update("DELETE FROM plan_guest_entry WHERE id=? AND token_hash=?", id, owner(authorization)) != 1)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "计划记录不存在");
    }

    private String owner(String authorization) {
        if (authorization == null || !authorization.matches("Bearer [A-Za-z0-9_-]{43}"))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "需要当前角色的访问令牌");
        String hash = digest(authorization.substring(7));
        Integer found = jdbc.queryForObject("SELECT COUNT(*) FROM plan_guest WHERE token_hash=?", Integer.class, hash);
        if (found == null || found == 0) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "访问令牌无效");
        return hash;
    }

    private static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
}
