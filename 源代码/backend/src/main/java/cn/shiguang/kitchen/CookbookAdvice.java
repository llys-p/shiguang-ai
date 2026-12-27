package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import java.util.stream.*;

/** Small, local-only index of original editorial notes; never fetch URLs while serving a chat. */
final class CookbookAdvice {
    private CookbookAdvice() {}
    private static final List<JsonNode> NOTES = load();
    private static List<JsonNode> load() {
        try (var in = CookbookAdvice.class.getResourceAsStream("/knowledge/cooking-notes.json")) {
            if (in == null) return List.of();
            JsonNode root = new ObjectMapper().readTree(in);
            if (!root.isArray()) return List.of();
            List<JsonNode> notes = new ArrayList<>();
            root.forEach(n -> { if (notes.size() < 150 && n.path("keywords").isArray() && n.path("summary").isTextual()) notes.add(n); });
            return List.copyOf(notes);
        } catch (java.io.IOException e) { return List.of(); }
    }
    private static int score(String query, JsonNode item) {
        int score = 0;
        for (var term: item.path("keywords")) {
            String key = term.asText("").strip().toLowerCase(Locale.ROOT);
            if (key.length() >= 2 && query.contains(key)) score += Math.min(8, key.length());
        }
        String title = item.path("title").asText("").strip();
        return score + (title.length() >= 3 && query.contains(title) ? 12 : 0);
    }
    static List<JsonNode> find(String query) {
        if (query == null || query.isBlank()) return List.of();
        String q = query.strip().toLowerCase(Locale.ROOT);
        return NOTES.stream().filter(n -> score(q,n) > 0)
            .sorted(Comparator.<JsonNode>comparingInt(n -> score(q,n)).reversed()).limit(2).toList();
    }
    static String localText(String query) {
        var notes = find(query);
        if (notes.isEmpty()) return "";
        var n = notes.get(0);
        String answer = n.path("summary").asText("");
        String check = n.path("check").asText("");
        String source = n.path("sourceLinks").path(0).path("title").asText("");
        return answer + (check.isBlank() ? "" : "\n\n可以这样判断：" + check) +
            (source.isBlank() ? "" : "\n\n相关阅读：" + source + "（本地厨艺笔记，非原文摘录）。");
    }
}
