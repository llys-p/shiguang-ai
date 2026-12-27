package cn.shiguang.kitchen;

import java.util.*;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static cn.shiguang.kitchen.PlazaCatalog.*;

/** 美食广场的只读浏览接口与收藏接口。收藏写入独立表，不触碰计划与饮食记录。 */
@RestController
@RequestMapping("/api/plaza")
class PlazaController {
    private final PlazaCatalog plaza;
    private final MenuMapper db;
    private final JdbcTemplate jdbc;
    private final GuestIdentity identity;
    private final RecommendationPreferences preferences;
    private final PantryMatcher matcher;

    PlazaController(PlazaCatalog plaza, MenuMapper db, JdbcTemplate jdbc, GuestIdentity identity,
                    RecommendationPreferences preferences, PantryMatcher matcher) {
        this.plaza = plaza;
        this.db = db;
        this.jdbc = jdbc;
        this.identity = identity;
        this.preferences = preferences; this.matcher = matcher;
    }

    record FavoriteIds(List<Integer> ids) {}

    @GetMapping("/home")
    Home home(@RequestHeader(value = "Authorization", required = false) String authorization,
              @RequestParam(required = false) String recent,
              @RequestParam(required = false) String liked,
              @RequestParam(required = false) String disliked,
              @RequestParam(required = false) String stock,
              @RequestParam(required = false) String avoid,
              @RequestParam(required = false) String tools,
              @RequestParam(required = false) String ingredientLikes,
              @RequestParam(required = false) String ingredientDislikes,
              @RequestParam(required = false) String goal) {
        Snapshot snapshot = plaza.snapshot();
        Set<Integer> favorites = favoritesOf(authorization);
        List<Card> latest = snapshot.cards().stream()
                .sorted(Comparator.comparingInt(Card::id))
                .limit(12).toList();
        List<Card> guesses = plaza.guesses(snapshot, favorites, ids(recent), ids(liked), ids(disliked), 6);
        String owner = identity.optionalOwner(authorization);
        if (owner != null && !guesses.isEmpty()) {
            Set<Integer> available = ids(stock), excluded = ids(avoid);
            Set<Integer> equipment = ids(tools).isEmpty() ? db.tools().stream().map(Models.Label::id)
                    .collect(java.util.stream.Collectors.toSet()) : ids(tools);
            var allowed = matcher.match(new PantryMatcher.Request(1, available, equipment, excluded,
                    available.stream().collect(java.util.stream.Collectors.toMap(i -> i, i -> 5000)), Set.of(), true));
            var scores = new HashMap<Integer, Double>();
            preferences.rank(allowed, preferences.load(owner), new RecommendationPreferences.Signals(
                    ids(ingredientLikes), ids(ingredientDislikes), ids(recent), goal))
                    .forEach(item -> scores.put(item.recipe().dish().id(), item.score()));
            guesses = guesses.stream().filter(card -> scores.containsKey(card.id()))
                    .sorted(Comparator.comparingDouble((Card card) -> scores.get(card.id())).reversed())
                    .toList();
        }
        return new Home(plaza.todayPicks(snapshot), plaza.topics(snapshot), plaza.quickGroups(snapshot),
                guesses, latest,
                snapshot.cards().size());
    }

    record Amount(int id, int gramsPerPerson) {}
    record CookingCard(Card card, List<Amount> amounts) {}

    // Reuse the full batch, including seasonings omitted from the card preview.
    @GetMapping("/cooking-index")
    List<CookingCard> cookingIndex() {
        Snapshot snapshot = plaza.snapshot();
        return snapshot.cards().stream().map(card -> new CookingCard(card,
                snapshot.linesByRecipe().getOrDefault(card.id(), List.of()).stream()
                        .map(line -> new Amount(line.id(), line.grams())).toList())).toList();
    }

    @GetMapping("/recipes")
    Page search(@RequestParam(required = false) String q,
                @RequestParam(required = false) String kind,
                @RequestParam(required = false) String flavor,
                @RequestParam(required = false) @Min(1) @Max(240) Integer maxMinutes,
                @RequestParam(required = false) @Positive Integer tool,
                @RequestParam(required = false) String topic,
                @RequestParam(defaultValue = "1") @Min(1) @Max(50) int page,
                @RequestParam(defaultValue = "12") @Min(1) @Max(24) int size) {
        if (q != null && q.length() > 40) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "搜索词过长");
        if (topic != null && !topic.isBlank() && jdbc.queryForObject(
                "SELECT COUNT(*) FROM plaza_topic WHERE slug=?", Integer.class, topic) == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "专题不存在");
        List<Card> matched = plaza.filter(plaza.snapshot().cards(), q, kind, flavor, maxMinutes, tool, topic, false);
        int from = Math.min((page - 1) * size, matched.size());
        int to = Math.min(from + size, matched.size());
        return new Page(matched.subList(from, to), matched.size(), page, size);
    }

    @GetMapping("/filters")
    Map<String, Object> filters() {
        Snapshot snapshot = plaza.snapshot();
        Map<String, Integer> kinds = new LinkedHashMap<>();
        for (Card card : snapshot.cards())
            if (!card.kind().isEmpty()) kinds.merge(card.kind(), 1, Integer::sum);
        Map<String, Integer> flavors = new LinkedHashMap<>();
        for (Card card : snapshot.cards())
            for (String flavor : card.flavors()) flavors.merge(flavor, 1, Integer::sum);
        List<Map<String, Object>> kindOptions = kinds.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(e -> Map.<String, Object>of("value", e.getKey(), "label", PlazaCatalog.kindLabel(e.getKey()),
                        "count", e.getValue()))
                .toList();
        List<Map<String, Object>> flavorOptions = flavors.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(e -> Map.<String, Object>of("value", e.getKey(), "label", flavorLabel(e.getKey()),
                        "count", e.getValue()))
                .toList();
        return Map.of("kinds", kindOptions, "flavors", flavorOptions, "tools", db.tools(),
                "minutes", List.of(15, 30, 60));
    }

    @GetMapping("/favorites")
    FavoriteIds favorites(@RequestHeader(value = "Authorization", required = false) String authorization) {
        return new FavoriteIds(new ArrayList<>(favoritesOf(authorization)));
    }

    @PutMapping("/favorites/{id}")
    @Transactional
    void addFavorite(@RequestHeader(value = "Authorization", required = false) String authorization,
                     @PathVariable @Positive int id) {
        String owner = identity.owner(authorization);
        if (db.dish(id) == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱不存在");
        try {
            jdbc.update("INSERT INTO plaza_favorite (owner_hash, recipe_id) VALUES (?, ?)", owner, id);
        } catch (org.springframework.dao.DuplicateKeyException alreadySaved) {
            // 重复收藏是幂等操作，不报错也不改动创建时间。
        }
    }

    @DeleteMapping("/favorites/{id}")
    @Transactional
    void removeFavorite(@RequestHeader(value = "Authorization", required = false) String authorization,
                        @PathVariable @Positive int id) {
        String owner = identity.owner(authorization);
        jdbc.update("DELETE FROM plaza_favorite WHERE owner_hash=? AND recipe_id=?", owner, id);
    }

    private Set<Integer> favoritesOf(String authorization) {
        String owner = identity.optionalOwner(authorization);
        if (owner == null) return Set.of();
        return new HashSet<>(jdbc.queryForList(
                "SELECT recipe_id FROM plaza_favorite WHERE owner_hash=? ORDER BY created_at DESC",
                Integer.class, owner));
    }

    private static Set<Integer> ids(String csv) {
        if (csv == null || csv.isBlank()) return Set.of();
        Set<Integer> values = new LinkedHashSet<>();
        for (String part : csv.split(",")) {
            String trimmed = part.strip();
            if (trimmed.isEmpty() || !trimmed.matches("\\d{1,9}")) continue;
            int id = Integer.parseInt(trimmed);
            if (id > 0 && values.size() < 30) values.add(id);
        }
        return values;
    }

    private static String flavorLabel(String flavor) {
        return switch (flavor) {
            case "SPICY" -> "微辣";
            case "SOUR" -> "酸香";
            case "SAVORY" -> "咸鲜";
            case "LIGHT" -> "清淡";
            default -> flavor;
        };
    }
}
