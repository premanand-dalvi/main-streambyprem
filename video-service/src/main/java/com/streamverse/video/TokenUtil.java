package com.streamverse.video;

import com.fasterxml.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

public final class TokenUtil {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String DEFAULT_EPHEMERAL_SECRET = UUID.randomUUID().toString();

    private TokenUtil() {}

    private static String secret() {
        String env = System.getenv("TOKEN_SECRET");
        if (env != null && !env.isBlank()) {
            return env.trim();
        }
        return DEFAULT_EPHEMERAL_SECRET;
    }

    @SuppressWarnings("unchecked")
    public static Map<String, Object> verify(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authHeader.substring("Bearer ".length()).trim();
        int dot = token.indexOf('.');
        if (dot <= 0 || dot >= token.length() - 1) {
            return null;
        }
        String payloadB64 = token.substring(0, dot);
        String sigB64 = token.substring(dot + 1);
        try {
            String expected = hmacSha256(payloadB64);
            boolean valid = MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.UTF_8),
                    sigB64.getBytes(StandardCharsets.UTF_8)
            );
            if (!valid) {
                return null;
            }
            byte[] decoded = Base64.getUrlDecoder().decode(payloadB64);
            Map<String, Object> payload = MAPPER.readValue(decoded, Map.class);
            Object expObj = payload.get("exp");
            if (expObj instanceof Number n && n.longValue() < Instant.now().getEpochSecond()) {
                return null;
            }
            return payload;
        } catch (Exception e) {
            return null;
        }
    }

    private static String hmacSha256(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        SecretKeySpec key = new SecretKeySpec(secret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        mac.init(key);
        byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    }
}
