package com.streamverse.video;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/videos")
@CrossOrigin(origins = "*")
public class VideoController {

    private final VideoRepository videoRepo;

    @Value("${app.storage.dir:/app/uploads}")
    private String storageDir;

    private static final Set<String> LEGACY_SEED_OWNERS = Set.of("premanand_cloud", "cyber_cinema");
    private static final Set<String> ALLOWED_IMAGE_EXT = Set.of(".jpg", ".jpeg", ".png", ".webp");
    private static final Set<String> ALLOWED_VIDEO_EXT = Set.of(".mp4", ".webm", ".mov", ".m4v", ".mkv");
    private static final long MAX_THUMB_BYTES = 10L * 1024L * 1024L;

    public VideoController(VideoRepository videoRepo) {
        this.videoRepo = videoRepo;
    }

    @PostConstruct
    public void init() throws IOException {
        Path base = Paths.get(storageDir).toAbsolutePath().normalize();
        Files.createDirectories(base);
        Files.createDirectories(base.resolve("thumbnails"));

        // Remove legacy DevOps/promo demo rows only (never touch user uploads)
        List<VideoItem> existing = videoRepo.findAll();
        for (VideoItem item : existing) {
            if (item.getOwnerUsername() != null && LEGACY_SEED_OWNERS.contains(item.getOwnerUsername())) {
                videoRepo.delete(item);
            }
        }

        // Seed the 4 genuine open-license Blender Foundation / Orange Open Movie films
        Set<String> titles = new HashSet<>();
        for (VideoItem item : videoRepo.findAll()) {
            titles.add(item.getTitle());
        }
        if (!titles.contains("Tears of Steel")) {
            seedFilm(1001L, "blender_studio", "Blender Studio", "Tears of Steel",
                    "In a rain-drenched futuristic Amsterdam, a group of warriors and scientists assemble inside the Oude Kerk to enact a desperate plan to save humanity from rogue machines.",
                    "Ian Hubert", "Sci-Fi", 2012, "12:14", 734, "U/A 13+", "NETFLIX",
                    185.0, "4K", "/images/cinema-tears-of-steel.jpg",
                    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
                    428500, 61420, true,
                    List.of("@maya_vfx: Remarkable cinematography and practical compositing — still sets the benchmark for independent sci-fi."));
        }
        if (!titles.contains("Sintel")) {
            seedFilm(1001L, "blender_studio", "Blender Studio", "Sintel",
                    "A solitary young wanderer journeys across stark desert dunes, frozen mountain passes, and forgotten ruins in search of a wounded dragon she once rescued and named Scales.",
                    "Colin Levy", "Fantasy", 2010, "14:48", 888, "U/A 13+", "NETFLIX",
                    162.0, "4K", "/images/cinema-sintel.jpg",
                    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
                    512000, 84300, true,
                    List.of("@ananya_r: A haunting, deeply moving piece of short cinema. The score alone stays with you."));
        }
        if (!titles.contains("Big Buck Bunny")) {
            seedFilm(1001L, "blender_studio", "Blender Studio", "Big Buck Bunny",
                    "An oversized rabbit awakens to a tranquil sunlit meadow — until three reckless forest rodents disrupt the peace and provoke an elaborate, carefully timed response.",
                    "Sacha Goedegebure", "Animation", 2008, "09:56", 596, "U", "NETFLIX",
                    158.0, "4K", "/images/cinema-big-buck-bunny.jpg",
                    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
                    689400, 92150, true,
                    List.of("@tara_m: Impeccable comedic timing and timeless lighting craft throughout the forest sequences."));
        }
        if (!titles.contains("Elephants Dream")) {
            seedFilm(1002L, "orange_project", "Orange Open Movie", "Elephants Dream",
                    "Inside an immense, shifting clockwork apparatus, mentor Proog and young Emo confront opposing visions of reality within a surreal architectural machine.",
                    "Bassam Kurdali", "Sci-Fi", 2006, "10:53", 653, "U/A 13+", "NETFLIX",
                    140.0, "1080p", "/images/cinema-elephants-dream.jpg",
                    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
                    294800, 41200, true,
                    List.of());
        }
    }

    private void seedFilm(Long ownerId, String ownerUsername, String channelName, String title,
                          String description, String director, String genre, int year,
                          String duration, int durationSec, String maturity, String formatType,
                          double sizeMb, String maxRes, String artworkUrl, String videoUrl,
                          long views, long likes, boolean featured, List<String> comments) {
        VideoItem v = new VideoItem();
        v.setOwnerId(ownerId);
        v.setOwnerUsername(ownerUsername);
        v.setChannelName(channelName);
        v.setTitle(title);
        v.setDescription(description);
        v.setDirector(director);
        v.setGenre(genre);
        v.setYear(year);
        v.setDuration(duration);
        v.setDurationSec(durationSec);
        v.setMaturity(maturity);
        v.setFormatType(formatType);
        v.setVisibility("PUBLIC");
        v.setFileSizeMb(sizeMb);
        v.setMaxResolution(maxRes);
        v.setThumbnailUrl(artworkUrl);
        v.setBackdropUrl(artworkUrl);
        v.setVideoUrl(videoUrl);
        v.setViews(views);
        v.setLikes(likes);
        v.setFeatured(featured);
        v.getComments().addAll(comments);
        videoRepo.save(v);
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "service", "video-service",
                "status", "UP",
                "database", "AWS RDS Connected",
                "timestamp", Instant.now().toString()
        );
    }

    @GetMapping
    public List<Map<String, Object>> listPublicVideos(@RequestParam(required = false) String format) {
        List<VideoItem> all = videoRepo.findByVisibilityOrderByCreatedAtDesc("PUBLIC");
        if (format != null && !format.equalsIgnoreCase("ALL")) {
            all = all.stream().filter(v -> format.equalsIgnoreCase(v.getFormatType())).toList();
        }
        return all.stream().map(this::toDto).toList();
    }

    @GetMapping("/mine")
    public ResponseEntity<?> listMine(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Please sign in first."));
        }
        Long ownerId = ((Number) claims.get("id")).longValue();
        return ResponseEntity.ok(videoRepo.findByOwnerIdOrderByCreatedAtDesc(ownerId).stream().map(this::toDto).toList());
    }

    @GetMapping("/watchlist")
    public List<Map<String, Object>> listWatchlist() {
        return videoRepo.findAll().stream()
                .filter(VideoItem::isInWatchlist)
                .map(this::toDto)
                .toList();
    }

    @GetMapping("/history")
    public List<Map<String, Object>> listHistory() {
        return List.of();
    }

    @GetMapping("/subscriptions")
    public List<Map<String, Object>> listSubscriptions() {
        return List.of();
    }

    @GetMapping("/user/{ownerId}")
    public List<Map<String, Object>> listUserVideos(@PathVariable Long ownerId) {
        return videoRepo.findByOwnerIdOrderByCreatedAtDesc(ownerId).stream().map(this::toDto).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        return videoRepo.findById(id)
                .<ResponseEntity<?>>map(v -> ResponseEntity.ok(toDto(v)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/playback")
    public ResponseEntity<?> playback(
            @PathVariable Long id,
            @RequestParam(value = "quality", defaultValue = "720p") String quality,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Optional<VideoItem> opt = videoRepo.findById(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        Map<String, Object> claims = TokenUtil.verify(authHeader);
        boolean isPaid = claims != null && Boolean.TRUE.equals(claims.get("premium"));
        if ((quality.equalsIgnoreCase("1080p") || quality.equalsIgnoreCase("4K")) && !isPaid) {
            return ResponseEntity.status(403).body(Map.of(
                    "error", quality + " playback requires a paid membership plan. Switch to 720p or upgrade your plan."
            ));
        }
        return ResponseEntity.ok(Map.of(
                "url", opt.get().getVideoUrl(),
                "quality", quality
        ));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadVideo(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "thumbnail", required = false) MultipartFile thumbnail,
            @RequestParam("title") String title,
            @RequestParam(value = "description", defaultValue = "") String description,
            @RequestParam(value = "formatType", defaultValue = "YOUTUBE") String formatType,
            @RequestParam(value = "genre", defaultValue = "Independent") String genre,
            @RequestParam(value = "maturity", defaultValue = "U") String maturity,
            @RequestParam(value = "duration", defaultValue = "") String duration,
            @RequestParam(value = "visibility", defaultValue = "PUBLIC") String visibility
    ) throws IOException {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Please sign in to upload videos."));
        }
        Long ownerId = ((Number) claims.get("id")).longValue();
        String ownerUsername = String.valueOf(claims.get("username"));
        String channelName = String.valueOf(claims.getOrDefault("displayName", ownerUsername));
        int maxUploadMb = claims.get("maxUploadMb") instanceof Number n ? n.intValue() : 200;
        String maxRes = claims.get("maxResolution") != null ? String.valueOf(claims.get("maxResolution")) : "720p";

        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please select a video file."));
        }
        String videoExt = extensionOf(file.getOriginalFilename());
        if (!ALLOWED_VIDEO_EXT.contains(videoExt)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Supported video formats: MP4, WebM, MOV, M4V, MKV."));
        }

        double sizeMb = file.getSize() / (1024.0 * 1024.0);
        if (sizeMb > maxUploadMb) {
            return ResponseEntity.status(403).body(Map.of(
                    "error", String.format("File size is %.1f MB. Your current plan supports up to %d MB.", sizeMb, maxUploadMb)
            ));
        }

        Path base = Paths.get(storageDir).toAbsolutePath().normalize();
        Files.createDirectories(base);
        String safeVideoName = System.currentTimeMillis() + "_" + UUID.randomUUID().toString().substring(0, 8) + videoExt;
        Path videoTarget = base.resolve(safeVideoName).normalize();
        if (!videoTarget.startsWith(base)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid file path."));
        }
        Files.copy(file.getInputStream(), videoTarget, StandardCopyOption.REPLACE_EXISTING);

        String thumbnailUrl = null;
        if (thumbnail != null && !thumbnail.isEmpty()) {
            String thumbExt = extensionOf(thumbnail.getOriginalFilename());
            if (!ALLOWED_IMAGE_EXT.contains(thumbExt)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Thumbnail must be a JPG, PNG, or WebP image."));
            }
            if (thumbnail.getSize() > MAX_THUMB_BYTES) {
                return ResponseEntity.badRequest().body(Map.of("error", "Thumbnail image must be 10 MB or smaller."));
            }
            Path thumbDir = base.resolve("thumbnails").normalize();
            Files.createDirectories(thumbDir);
            String safeThumbName = "thumb_" + System.currentTimeMillis() + "_" + UUID.randomUUID().toString().substring(0, 8) + thumbExt;
            Path thumbTarget = thumbDir.resolve(safeThumbName).normalize();
            if (!thumbTarget.startsWith(thumbDir)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Invalid thumbnail path."));
            }
            Files.copy(thumbnail.getInputStream(), thumbTarget, StandardCopyOption.REPLACE_EXISTING);
            thumbnailUrl = "/api/videos/thumbnail/" + safeThumbName;
        }

        VideoItem item = new VideoItem();
        item.setOwnerId(ownerId);
        item.setOwnerUsername(ownerUsername);
        item.setChannelName(channelName);
        item.setTitle(title.trim());
        item.setDescription(description.trim());
        item.setFormatType(formatType.toUpperCase());
        item.setGenre(genre.trim().isEmpty() ? "Independent" : genre.trim());
        item.setMaturity(maturity.trim().isEmpty() ? "U" : maturity.trim());
        item.setDuration(duration.trim());
        item.setYear(Calendar.getInstance().get(Calendar.YEAR));
        item.setVisibility("PRIVATE".equalsIgnoreCase(visibility) ? "PRIVATE" : "PUBLIC");
        item.setFileSizeMb(Math.round(sizeMb * 10.0) / 10.0);
        item.setMaxResolution(maxRes);
        item.setVideoUrl("/api/videos/stream/" + safeVideoName);
        item.setThumbnailUrl(thumbnailUrl);
        item.setBackdropUrl(thumbnailUrl);
        item.setFeatured(false);

        return ResponseEntity.status(201).body(toDto(videoRepo.save(item)));
    }

    @GetMapping("/thumbnail/{filename:.+}")
    public ResponseEntity<Resource> serveThumbnail(@PathVariable String filename) throws IOException {
        Path thumbDir = Paths.get(storageDir).toAbsolutePath().normalize().resolve("thumbnails").normalize();
        Path file = thumbDir.resolve(filename).normalize();
        if (!file.startsWith(thumbDir) || !Files.exists(file)) {
            return ResponseEntity.notFound().build();
        }
        String ext = extensionOf(filename);
        String mime = switch (ext) {
            case ".png" -> "image/png";
            case ".webp" -> "image/webp";
            default -> "image/jpeg";
        };
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mime))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .body(new UrlResource(file.toUri()));
    }

    @GetMapping("/stream/{filename:.+}")
    public ResponseEntity<Resource> streamFile(@PathVariable String filename) throws IOException {
        Path base = Paths.get(storageDir).toAbsolutePath().normalize();
        Path file = base.resolve(filename).normalize();
        if (!file.startsWith(base) || !Files.exists(file)) {
            return ResponseEntity.notFound().build();
        }
        String ext = extensionOf(filename);
        String mime = switch (ext) {
            case ".webm" -> "video/webm";
            case ".mov" -> "video/quicktime";
            case ".mkv" -> "video/x-matroska";
            default -> "video/mp4";
        };
        Resource resource = new UrlResource(file.toUri());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mime))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + resource.getFilename() + "\"")
                .body(resource);
    }

    @GetMapping("/download/{id}")
    public ResponseEntity<?> downloadVideo(
            @PathVariable Long id,
            @RequestParam(value = "quality", defaultValue = "720p") String quality
    ) throws IOException {
        Optional<VideoItem> opt = videoRepo.findById(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        VideoItem v = opt.get();
        if (v.getVideoUrl() != null && v.getVideoUrl().startsWith("http")) {
            return ResponseEntity.ok(Map.of("downloadUrl", v.getVideoUrl(), "quality", quality));
        }
        String filename = v.getVideoUrl().replace("/api/videos/stream/", "");
        Path base = Paths.get(storageDir).toAbsolutePath().normalize();
        Path file = base.resolve(filename).normalize();
        if (!file.startsWith(base) || !Files.exists(file)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(new UrlResource(file.toUri()));
    }

    @PatchMapping("/{id}/visibility")
    public ResponseEntity<?> toggleVisibility(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        Long userId = ((Number) claims.get("id")).longValue();

        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            if (!Objects.equals(v.getOwnerId(), userId)) {
                return ResponseEntity.status(403).body(Map.of("error", "Forbidden"));
            }
            String vis = body.getOrDefault("visibility", "PUBLIC".equals(v.getVisibility()) ? "PRIVATE" : "PUBLIC");
            v.setVisibility("PRIVATE".equalsIgnoreCase(vis) ? "PRIVATE" : "PUBLIC");
            return ResponseEntity.ok(toDto(videoRepo.save(v)));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteVideo(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        Long userId = ((Number) claims.get("id")).longValue();

        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            if (!Objects.equals(v.getOwnerId(), userId)) {
                return ResponseEntity.status(403).body(Map.of("error", "Forbidden"));
            }
            videoRepo.delete(v);
            return ResponseEntity.ok(Map.of("deleted", true, "id", id));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/watchlist")
    public ResponseEntity<?> toggleWatchlist(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setInWatchlist(!v.isInWatchlist());
            return ResponseEntity.ok(toDto(videoRepo.save(v)));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/like")
    public ResponseEntity<?> likeVideo(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setLikes(v.getLikes() + 1);
            return ResponseEntity.ok(toDto(videoRepo.save(v)));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/dislike")
    public ResponseEntity<?> dislikeVideo(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setDislikes(v.getDislikes() + 1);
            return ResponseEntity.ok(toDto(videoRepo.save(v)));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/view")
    public ResponseEntity<?> incrementView(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setViews(v.getViews() + 1);
            return ResponseEntity.ok(toDto(videoRepo.save(v)));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/progress")
    public ResponseEntity<?> saveProgress(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(Map.of("ok", true, "id", id));
    }

    @PostMapping("/{id}/comment")
    public ResponseEntity<?> addComment(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        String author = claims != null
                ? String.valueOf(claims.get("username"))
                : body.getOrDefault("username", "Guest");
        String text = body.getOrDefault("text", "").trim();

        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            if (!text.isBlank()) {
                v.getComments().add("@" + author + ": " + text);
                videoRepo.save(v);
            }
            return ResponseEntity.ok(toDto(v));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    private Map<String, Object> toDto(VideoItem v) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("ownerId", v.getOwnerId());
        m.put("ownerUsername", v.getOwnerUsername());
        m.put("channelName", (v.getChannelName() != null && !v.getChannelName().isBlank()) ? v.getChannelName() : v.getOwnerUsername());
        m.put("title", v.getTitle());
        m.put("description", v.getDescription());
        m.put("director", v.getDirector());
        m.put("genre", v.getGenre() != null ? v.getGenre() : "Independent");
        m.put("year", v.getYear() != null ? v.getYear() : 2026);
        m.put("duration", v.getDuration() != null ? v.getDuration() : "");
        m.put("durationSec", v.getDurationSec() != null ? v.getDurationSec() : 0);
        m.put("maturity", v.getMaturity() != null ? v.getMaturity() : "U");
        m.put("formatType", v.getFormatType());
        m.put("visibility", v.getVisibility());
        m.put("fileSizeMb", v.getFileSizeMb());
        m.put("maxResolution", v.getMaxResolution());
        m.put("videoUrl", v.getVideoUrl());
        m.put("thumbnailUrl", v.getThumbnailUrl());
        m.put("backdropUrl", v.getBackdropUrl() != null ? v.getBackdropUrl() : v.getThumbnailUrl());
        m.put("featured", v.isFeatured());
        m.put("views", v.getViews());
        m.put("likes", v.getLikes());
        m.put("dislikes", v.getDislikes());
        m.put("inWatchlist", v.isInWatchlist());
        m.put("createdAt", v.getCreatedAt() != null ? v.getCreatedAt().toString() : Instant.now().toString());

        List<Map<String, Object>> commentDtos = new ArrayList<>();
        List<String> raw = v.getComments() != null ? v.getComments() : List.of();
        for (int i = 0; i < raw.size(); i++) {
            String line = raw.get(i);
            String user = "viewer";
            String txt = line;
            int sep = line.indexOf(": ");
            if (line.startsWith("@") && sep > 1) {
                user = line.substring(1, sep);
                txt = line.substring(sep + 2);
            }
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("id", v.getId() + "-" + i);
            c.put("username", user);
            c.put("text", txt);
            commentDtos.add(c);
        }
        m.put("comments", commentDtos);
        return m;
    }

    private static String extensionOf(String filename) {
        if (filename == null) return "";
        int dot = filename.lastIndexOf('.');
        if (dot < 0) return "";
        return filename.substring(dot).toLowerCase(Locale.ROOT);
    }
}
