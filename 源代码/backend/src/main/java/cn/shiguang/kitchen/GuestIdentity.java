package cn.shiguang.kitchen;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * 设备端的匿名角色凭证。收藏、计划等个人数据都以 SHA-256 后的令牌哈希为所有者，
 * 数据库里不保存可用令牌原文，也不会把不同设备的数据混在一起。
 */
@Component
class GuestIdentity {
    private final JdbcTemplate jdbc;

    GuestIdentity(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    String owner(String authorization) {
        if (authorization == null || !authorization.matches("Bearer [A-Za-z0-9_-]{43}"))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "需要当前角色的访问令牌");
        String hash = digest(authorization.substring(7));
        Integer found = jdbc.queryForObject("SELECT COUNT(*) FROM plan_guest WHERE token_hash=?", Integer.class, hash);
        if (found == null || found == 0) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "访问令牌无效");
        return hash;
    }

    /** 可选身份：没有令牌时返回 null，只读接口仍然可用。 */
    String optionalOwner(String authorization) {
        if (authorization == null || authorization.isBlank()) return null;
        return owner(authorization);
    }

    static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
