package cn.shiguang.kitchen;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Selects the current device's DeepSeek key without keeping it on the server. */
record AiConnection(String url, String model, String key) {
    private static final String DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
    private static final String DEEPSEEK_MODEL = "deepseek-flash";

    static AiConnection current(String defaultUrl, String defaultModel, String defaultKey) {
        var attributes = RequestContextHolder.getRequestAttributes();
        if (attributes instanceof ServletRequestAttributes servlet) {
            HttpServletRequest request = servlet.getRequest();
            String supplied = request.getHeader("X-Shiguang-AI-Key");
            if (supplied != null && supplied.length() >= 8 && supplied.length() <= 200
                    && supplied.startsWith("sk-") && supplied.matches("[A-Za-z0-9_-]+")) {
                return new AiConnection(DEEPSEEK_URL, DEEPSEEK_MODEL, supplied);
            }
        }
        return new AiConnection(defaultUrl, defaultModel, defaultKey);
    }

    boolean available() {
        return !url.isBlank() && !model.isBlank()
                && (!url.startsWith("https://api.deepseek.com/") || !key.isBlank());
    }
}
