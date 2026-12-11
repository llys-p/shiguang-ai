package cn.shiguang.kitchen;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Analysis of self-reported records. Its TDEE range is exploratory, never a measured value. */
@Service
class EnergyCalibrationService {
    static final String METHOD = "SHIGUANG_TREND_RANGE_1";
    private static final ZoneId LOCAL_ZONE = ZoneId.of("Asia/Shanghai");

    record Day(LocalDate date, boolean foodLogComplete, List<RecipeNutritionService.Food> foods,
               BigDecimal weightKg, BigDecimal waistCm, BigDecimal bodyFatPercent,
               Integer steps, Integer activityMinutes, String trainingKind,
               boolean trainingCompleted, String trainingPerformance) {}
    record PlanProgress(int planned, int completed) {}
    record ReviewRequest(LocalDate endDate, List<Day> days, PlanProgress plan,
                         boolean eatingDisorderRisk) {}
    record Quality(int observationDays, int markedCompleteDays, int nutritionCoveredDays,
                   int weightDays, int activityDays, List<Integer> weightsPerWeek,
                   List<Integer> activityPerWeek, String level, List<String> gaps) {}
    record Intake(Double kcal, Double protein, Double carbs, Double fat, Double fiber) {}
    record Trend(List<Double> weeklyMeanWeights, Double weeklyWeightChangeKg,
                 Double firstWeekWeightKg, Double lastWeekWeightKg, Double waistChangeCm,
                 Double bodyFatChangePercent, Double stepsChange, Integer completedTrainingDays,
                 Integer performanceNoteDays, Double planCompletionPercent) {}
    record Review(String id, String status, String methodVersion, String confidence,
                  LocalDate observationStart, LocalDate observationEnd, int profileVersion,
                  String goal, Integer originalPredictedTdee, Integer currentPredictedTdee,
                  Integer exploratoryTdeeLow, Integer exploratoryTdeeHigh,
                  Integer previousTarget, Integer proposedTarget, int deltaKcal,
                  Quality quality, Intake intake, Trend trend, List<String> findings,
                  String reason, String caveat) {}
    record Current(boolean active, String reviewId, String goal, Integer baselineTarget,
                   Integer confirmedTarget, Integer deltaKcal, LocalDate effectiveDate,
                   EnergyCalculationService.Result result, String reason) {}
    record HistoryItem(Review review, String decision, String createdAt) {}
    record Decision(String reviewId, String action, Integer previousTarget,
                    Integer confirmedTarget, String message) {}

    private record Profile(int version, EnergyCalculationService.Input input,
                           EnergyCalculationService.Result result) {}
    private record StoredReview(Review review, String hash, int profileVersion,
                                java.sql.Timestamp createdAt) {}

    @Value("${kitchen.calibration.window-days:28}") int windowDays;
    @Value("${kitchen.calibration.min-observed-days:21}") int minObservedDays;
    @Value("${kitchen.calibration.min-covered-ratio:0.80}") double minCoveredRatio;
    @Value("${kitchen.calibration.min-weights-per-week:4}") int minWeightsPerWeek;
    @Value("${kitchen.calibration.min-activity-days-per-week:3}") int minActivityPerWeek;
    @Value("${kitchen.calibration.max-weight-jump-kg:3.0}") double maxWeightJumpKg;
    @Value("${kitchen.calibration.max-adjustment-kcal:100}") int maxAdjustmentKcal;
    @Value("${kitchen.calibration.energy-density-low:5500}") int densityLow;
    @Value("${kitchen.calibration.energy-density-high:9000}") int densityHigh;
    @Value("${kitchen.calibration.intake-uncertainty:0.15}") double intakeUncertainty;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final EnergyCalculationService energy;
    private final RecipeNutritionService nutrition;

    EnergyCalibrationService(JdbcTemplate jdbc, ObjectMapper json,
                             EnergyCalculationService energy, RecipeNutritionService nutrition) {
        this.jdbc = jdbc; this.json = json; this.energy = energy; this.nutrition = nutrition;
    }

    @Transactional
    Review review(String owner, ReviewRequest request) {
        validateRequest(request);
        Profile profile = profile(owner);
        if (profile == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "请先保存成人身体档案和目标。");
        LocalDate end = request.endDate();
        LocalDate start = end.minusDays(windowDays - 1);
        Map<LocalDate, Day> days = index(request.days(), start, end);
        Current current = current(owner, profile);
        int previousTarget = current.active() ? current.confirmedTarget() :
                profile.result().targetKcal() == null ? 0 : profile.result().targetKcal();
        String hash = digest(write(Map.of("request", request, "profileVersion", profile.version(),
                "previousTarget", previousTarget)));
        List<Review> duplicate = jdbc.query("""
                SELECT review_json FROM guest_energy_calibration_review WHERE token_hash=? AND request_hash=?
                """, (rs, row) -> read(rs.getString(1), Review.class), owner, hash);
        if (!duplicate.isEmpty()) return duplicate.get(0);

        Review result = analyse(profile, owner, request, days, start, end, previousTarget);
        jdbc.update("""
                INSERT INTO guest_energy_calibration_review
                (id,token_hash,request_hash,profile_version,status,review_json) VALUES(?,?,?,?,?,?)
                """, result.id(), owner, hash, profile.version(), result.status(), write(result));
        return result;
    }

    private Review analyse(Profile profile, String owner, ReviewRequest request,
                           Map<LocalDate, Day> days, LocalDate start, LocalDate end, int previousTarget) {
        List<String> gaps = new ArrayList<>(), findings = new ArrayList<>();
        var base = profile.result();
        if (!"READY".equals(base.status())) gaps.add("当前档案不适用成人自动目标，请核对年龄、公式参数及特殊情况。");
        if (request.eatingDisorderRisk()) gaps.add("存在进食障碍风险，请与专业人员共同评估，不进行自动能量调整。");
        int observationDays = 0, completeDays = 0, coveredDays = 0, weightDays = 0, activityDays = 0;
        double kcal = 0, protein = 0, carbs = 0, fat = 0, fiber = 0;
        List<Integer> weightsPerWeek = new ArrayList<>(), activityPerWeek = new ArrayList<>();
        List<Double> weeklyWeights = new ArrayList<>();
        List<Map.Entry<LocalDate, Double>> chronologicalWeights = new ArrayList<>();
        int completedTraining = 0, performanceNotes = 0;
        List<Double> firstWaists = new ArrayList<>(), lastWaists = new ArrayList<>(),
                firstBodyFat = new ArrayList<>(), lastBodyFat = new ArrayList<>(),
                firstSteps = new ArrayList<>(), lastSteps = new ArrayList<>();
        List<Double> firstActivity = new ArrayList<>(), lastActivity = new ArrayList<>();
        for (int week = 0; week < (windowDays + 6) / 7; week++) {
            List<Double> weekWeights = new ArrayList<>();
            int weekActivity = 0;
            for (int offset = week * 7; offset < Math.min(windowDays, week * 7 + 7); offset++) {
                Day day = days.get(start.plusDays(offset));
                if (day == null) continue;
                if (hasObservation(day)) observationDays++;
                if (day.weightKg() != null) {
                    double value = day.weightKg().doubleValue();
                    weightDays++; weekWeights.add(value);
                    chronologicalWeights.add(Map.entry(day.date(), value));
                }
                if (day.activityMinutes() != null || day.steps() != null) {
                    activityDays++; weekActivity++;
                }
                if (day.trainingCompleted() && ("STRENGTH".equals(day.trainingKind()) || "MIXED".equals(day.trainingKind()))) completedTraining++;
                if (day.trainingPerformance() != null && !day.trainingPerformance().isBlank()) performanceNotes++;
                if (week == 0) {
                    add(firstWaists, day.waistCm()); add(firstBodyFat, day.bodyFatPercent());
                    if (day.steps() != null) firstSteps.add(day.steps().doubleValue());
                    if (day.activityMinutes() != null) firstActivity.add(day.activityMinutes().doubleValue());
                }
                if (week == (windowDays - 1) / 7) {
                    add(lastWaists, day.waistCm()); add(lastBodyFat, day.bodyFatPercent());
                    if (day.steps() != null) lastSteps.add(day.steps().doubleValue());
                    if (day.activityMinutes() != null) lastActivity.add(day.activityMinutes().doubleValue());
                }
                if (!day.foodLogComplete()) continue;
                completeDays++;
                if (day.foods() == null || day.foods().isEmpty()) continue;
                if (new HashSet<>(day.foods()).size() != day.foods().size()) {
                    gaps.add(day.date() + " 有完全重复的食物项目，请核对是否重复录入。");
                    continue;
                }
                try {
                    var summary = nutrition.summary(day.foods());
                    if (!summary.complete()) continue;
                    coveredDays++;
                    kcal += summary.total().kcal().doubleValue();
                    protein += summary.total().protein().doubleValue();
                    carbs += summary.total().carbs().doubleValue();
                    fat += summary.total().fat().doubleValue();
                    fiber += summary.total().fiber().doubleValue();
                } catch (IllegalArgumentException invalid) {
                    gaps.add(day.date() + " 食物名称、份量或菜谱无法核算。");
                }
            }
            weightsPerWeek.add(weekWeights.size()); activityPerWeek.add(weekActivity);
            weeklyWeights.add(weekWeights.size() >= minWeightsPerWeek ? mean(weekWeights) : null);
            if (weekWeights.size() < minWeightsPerWeek)
                gaps.add("第 " + (week + 1) + " 周体重 " + weekWeights.size() + "/" + minWeightsPerWeek + " 次。");
            if (weekActivity < minActivityPerWeek)
                gaps.add("第 " + (week + 1) + " 周活动 " + weekActivity + "/" + minActivityPerWeek + " 天。");
        }
        if (observationDays < minObservedDays)
            gaps.add("观察日 " + observationDays + "/" + minObservedDays + " 天。");
        int minCovered = (int) Math.ceil(windowDays * minCoveredRatio);
        if (coveredDays < minCovered)
            gaps.add("全天完整且营养可核算 " + coveredDays + "/" + minCovered + " 天（已标记完整 " + completeDays + " 天）。");
        chronologicalWeights.sort(Comparator.comparing(Map.Entry::getKey));
        for (int i = 1; i < chronologicalWeights.size(); i++) {
            var prior = chronologicalWeights.get(i - 1);
            var next = chronologicalWeights.get(i);
            if (java.time.temporal.ChronoUnit.DAYS.between(prior.getKey(), next.getKey()) <= 3
                    && Math.abs(next.getValue() - prior.getValue()) > maxWeightJumpKg) {
                gaps.add("体重在短期内跳变超过 " + maxWeightJumpKg + " kg，请核对 " + next.getKey() + " 的记录。");
                break;
            }
        }
        Double stepsChange = change(firstSteps, lastSteps, 3);
        Double activityChange = change(firstActivity, lastActivity, 3);
        if (activityChange != null && Math.abs(activityChange) > 30)
            gaps.add("首末周平均活动分钟变化较大，先观察活动稳定后的趋势。");
        if (stepsChange != null && Math.abs(stepsChange) > 3000)
            gaps.add("首末周平均步数变化较大，先观察活动稳定后的趋势。");
        Double slope = weeklyWeights.stream().allMatch(Objects::nonNull) ? slope(weeklyWeights) : null;
        Double firstWeight = weeklyWeights.isEmpty() ? null : weeklyWeights.get(0);
        Double lastWeight = weeklyWeights.isEmpty() ? null : weeklyWeights.get(weeklyWeights.size() - 1);
        if (slope != null && firstWeight != null && Math.abs(slope) > firstWeight * .015)
            gaps.add("体重周均变化较大，可能混有水分或其他影响，请先复核记录。");
        Intake intake = coveredDays == 0 ? new Intake(null, null, null, null, null) :
                new Intake(r1(kcal / coveredDays), r1(protein / coveredDays), r1(carbs / coveredDays),
                        r1(fat / coveredDays), r1(fiber / coveredDays));
        if (base.targetKcal() != null && intake.kcal() != null &&
                (intake.kcal() < base.targetKcal() * .7 || intake.kcal() > base.targetKcal() * 1.4))
            gaps.add("已记录摄入与目标差距较大，请核对漏记、份量或目标是否适用。");
        Double completion = request.plan() == null || request.plan().planned() == 0 ? null :
                r1(100.0 * request.plan().completed() / request.plan().planned());
        Trend trend = new Trend(weeklyWeights, slope == null ? null : r2(slope),
                firstWeight == null ? null : r2(firstWeight), lastWeight == null ? null : r2(lastWeight),
                change(firstWaists, lastWaists, 2), change(firstBodyFat, lastBodyFat, 2),
                stepsChange, completedTraining, performanceNotes, completion);
        String qualityLevel = gaps.isEmpty() && coveredDays >= windowDays - 1 && weightDays >= windowDays - 2
                ? "HIGH_RECORD_COMPLETENESS" : gaps.isEmpty() ? "MODERATE_RECORD_COMPLETENESS" : "INSUFFICIENT";
        Quality quality = new Quality(observationDays, completeDays, coveredDays, weightDays, activityDays,
                weightsPerWeek, activityPerWeek, qualityLevel, List.copyOf(gaps));
        Integer original = jdbc.query("""
                SELECT result_json FROM guest_energy_history WHERE token_hash=? ORDER BY version_no ASC LIMIT 1
                """, (rs, row) -> read(rs.getString(1), EnergyCalculationService.Result.class).tdeeKcal(), owner)
                .stream().filter(Objects::nonNull).findFirst().orElse(base.tdeeKcal());
        Integer low = null, high = null;
        if (gaps.isEmpty() && slope != null && intake.kcal() != null) {
            double[] values = new double[4]; int at = 0;
            for (double intakeFactor : new double[]{1 - intakeUncertainty, 1 + intakeUncertainty})
                for (int density : new int[]{densityLow, densityHigh})
                    values[at++] = intake.kcal() * intakeFactor - slope * density / 7.0;
            low = Math.max(0, (int) Math.floor(java.util.Arrays.stream(values).min().orElse(0)));
            high = (int) Math.ceil(java.util.Arrays.stream(values).max().orElse(0));
            findings.add("趋势反推仅给出宽区间，已计入自报摄入不确定性；它不是实测 TDEE，也不是 NIDDK 完整动态模型。");
            if (base.tdeeKcal() != null && (base.tdeeKcal() < low || base.tdeeKcal() > high))
                findings.add("初始预测 TDEE 位于探索性区间外，建议先核对记录与活动等级，不直接覆盖原预测。");
        }
        String goal = profile.input().goal() == null ? "BALANCE" : profile.input().goal();
        int delta = 0;
        String reason = gaps.isEmpty() ? "目前数据未支持修改能量目标。" : "数据质量不足，继续沿用当前目标。";
        if (gaps.isEmpty() && slope != null && base.targetKcal() != null) {
            double bodyWeight = profile.input().weightKg().doubleValue();
            if ("WEIGHT".equals(goal)) {
                if (slope < -bodyWeight * .0075) {
                    delta = maxAdjustmentKcal; reason = "体重周均下降较快，建议先核对恢复与摄入，并考虑小幅增加目标。";
                } else if (slope > -bodyWeight * .001 && completion == null) {
                    reason = "缺少计划执行情况，先建立可执行的餐单，不降低热量目标。";
                } else if (slope > -bodyWeight * .001 && completion < 70) {
                    reason = "体重变化较小，但计划执行率偏低；先简化计划，不降低热量目标。";
                } else if (slope > -bodyWeight * .001 && intake.kcal() > previousTarget * 1.1) {
                    reason = "体重变化较小且记录摄入高于目标；先核对份量与执行情况。";
                } else if (slope > -bodyWeight * .001) {
                    delta = -maxAdjustmentKcal; reason = "连续数周体重均值变化较小，记录和活动足够稳定，可考虑小幅调整。";
                } else reason = "体重周均按温和节奏变化，建议维持当前目标。";
            } else if ("FITNESS".equals(goal)) {
                if (completedTraining < 8) reason = "缺少足够的已完成力量训练，先建立规律训练，不凭体重增加判断增肌。";
                else if (intake.protein() < bodyWeight * 1.4) reason = "蛋白质记录较低，先核对食物与份量，不急于提高热量目标。";
                else if (slope > bodyWeight * .004) {
                    delta = -maxAdjustmentKcal; reason = "体重增长较快，无法据此判断是肌肉增长；可考虑小幅回调目标。";
                } else if (slope < .05) {
                    delta = maxAdjustmentKcal; reason = "训练与蛋白质记录较充分，但体重周均增长缓慢，可考虑小幅增加目标。";
                } else reason = "训练与体重趋势目前支持维持目标。";
            } else if ("MAINTAIN".equals(goal)) {
                if (Math.abs(slope) > bodyWeight * .0025) {
                    delta = slope > 0 ? -maxAdjustmentKcal : maxAdjustmentKcal;
                    reason = "体重周均持续偏离维持区间，可考虑小幅修正目标。";
                } else reason = "体重周均保持相对稳定，维持当前目标。";
            } else findings.add("健康饮食更关注食物多样性、蛋白质与膳食纤维，不因体重变化自动调热量。");
            if ("BALANCE".equals(goal)) reason = "健康饮食模式保持当前能量目标，优先改善饮食结构。";
        }
        if (intake.fiber() != null && intake.fiber() < 20)
            findings.add("已覆盖日膳食纤维估算较低，可回顾蔬菜、豆类和全谷物；未覆盖日不能推断。");
        if (completion != null && completion < 70)
            findings.add("近期计划执行率较低，优先调整餐单可执行性。");
        if (performanceNotes == 0 && "FITNESS".equals(goal))
            findings.add("没有训练表现记录，无法判断力量表现是否改善。");
        if (request.plan() == null || request.plan().planned() == 0)
            findings.add("没有可比较的计划餐次，计划执行率留空。");
        int limit = base.targetKcal() == null ? 0 : Math.min(maxAdjustmentKcal, Math.round(base.targetKcal() * .05f));
        int proposed = Math.max(base.targetKcal() == null ? 0 : base.targetKcal() - limit,
                Math.min(base.targetKcal() == null ? 0 : base.targetKcal() + limit, previousTarget + delta));
        delta = proposed - previousTarget;
        if (gaps.isEmpty() && delta == 0 && reason.contains("小幅"))
            reason = "已达到本轮保守目标调整上限，先继续观察，不重复叠加。";
        String status = gaps.isEmpty() ? delta == 0 ? "NO_CHANGE" : "PROPOSED" : "INSUFFICIENT";
        return new Review(UUID.randomUUID().toString(), status, METHOD, "LOW_SELF_REPORTED",
                start, end, profile.version(), goal, original, base.tdeeKcal(), low, high,
                base.targetKcal() == null ? null : previousTarget,
                base.targetKcal() == null || !gaps.isEmpty() ? null : proposed, delta,
                quality, intake, trend, List.copyOf(findings), reason,
                "自报摄入和体重不能测得真实 TDEE；范围采用可配置近似参数，不等同于 NIDDK 完整动态模型。任何调整均需用户确认。");
    }

    @Transactional
    Decision decide(String owner, String id, String action, ReviewRequest currentInput) {
        if (!Set.of("ACCEPT", "REJECT", "DEFER").contains(action))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择接受、拒绝或继续观察。");
        lockOwner(owner);
        StoredReview stored = stored(owner, id, true);
        if (stored == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "找不到当前角色的校准建议。");
        Review review = stored.review();
        List<String> previous = jdbc.query("""
                SELECT action FROM guest_energy_target_event WHERE token_hash=? AND review_id=? ORDER BY created_at DESC LIMIT 1
                """, (rs, row) -> rs.getString(1), owner, id);
        if (!previous.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "这条建议已经处理，请重新评估。");
        Integer confirmed = null;
        if ("ACCEPT".equals(action)) {
            if (!"PROPOSED".equals(review.status()))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "这条建议没有可接受的目标变更。");
            Profile profile = profile(owner);
            if (profile == null || profile.version() != stored.profileVersion())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "身体档案或目标已变化，请重新评估。");
            Current active = current(owner, profile);
            int activeTarget = active.active() ? active.confirmedTarget() :
                    profile.result().targetKcal() == null ? 0 : profile.result().targetKcal();
            if (activeTarget != review.previousTarget())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "目标已被另一条建议更新，请重新评估后确认。");
            if (stored.createdAt().toInstant().isBefore(java.time.Instant.now().minus(java.time.Duration.ofDays(7))))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "建议已过期，请重新评估。");
            validateRequest(currentInput);
            Map<LocalDate, Day> ignored = index(currentInput.days(), review.observationStart(), review.observationEnd());
            String currentHash = digest(write(Map.of("request", currentInput, "profileVersion", profile.version(),
                    "previousTarget", review.previousTarget())));
            if (!stored.hash().equals(currentHash))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "记录或计划已修改，请重新评估后确认。");
            var base = profile.result();
            energy.withConfirmedTarget(base, review.proposedTarget());
            confirmed = review.proposedTarget();
            jdbc.update("DELETE FROM guest_energy_target_current WHERE token_hash=?", owner);
            jdbc.update("""
                    INSERT INTO guest_energy_target_current
                    (token_hash,review_id,profile_version,goal,baseline_target,confirmed_target,effective_date)
                    VALUES(?,?,?,?,?,?,?)
                    """, owner, id, profile.version(), review.goal(), base.targetKcal(), confirmed,
                    LocalDate.now(LOCAL_ZONE));
        }
        jdbc.update("""
                INSERT INTO guest_energy_target_event
                (id,token_hash,review_id,action,previous_target,proposed_target,confirmed_target,reason)
                VALUES(?,?,?,?,?,?,?,?)
                """, UUID.randomUUID().toString(), owner, id, action, review.previousTarget(),
                review.proposedTarget(), confirmed, review.reason());
        return new Decision(id, action, review.previousTarget(), confirmed,
                "ACCEPT".equals(action) ? "已保存新的目标版本；历史计划和实际记录保持原样。" :
                        "REJECT".equals(action) ? "已拒绝这次建议，目标保持不变。" : "已标记继续观察，目标保持不变。");
    }

    @Transactional
    Decision reset(String owner) {
        lockOwner(owner);
        Current current = current(owner, profile(owner));
        if (!current.active()) return new Decision(null, "RESET", null, null, "当前没有已确认的调整。");
        jdbc.update("DELETE FROM guest_energy_target_current WHERE token_hash=?", owner);
        jdbc.update("""
                INSERT INTO guest_energy_target_event
                (id,token_hash,review_id,action,previous_target,proposed_target,confirmed_target,reason)
                VALUES(?,?,?,?,?,?,?,?)
                """, UUID.randomUUID().toString(), owner, current.reviewId(), "RESET",
                current.confirmedTarget(), current.baselineTarget(), current.baselineTarget(), "用户恢复初始预测目标。");
        return new Decision(current.reviewId(), "RESET", current.confirmedTarget(), current.baselineTarget(),
                "已恢复初始预测目标，历史版本仍保留。");
    }

    Current current(String owner) { return current(owner, profile(owner)); }
    private Current current(String owner, Profile profile) {
        List<Current> rows = jdbc.query("""
                SELECT review_id,profile_version,goal,baseline_target,confirmed_target,effective_date
                FROM guest_energy_target_current WHERE token_hash=?
                """, (rs, row) -> {
                    int baseline = rs.getInt("baseline_target"), confirmed = rs.getInt("confirmed_target");
                    boolean active = profile != null && profile.version() == rs.getInt("profile_version")
                            && "READY".equals(profile.result().status())
                            && Objects.equals(profile.result().goal(), rs.getString("goal"))
                            && Objects.equals(profile.result().targetKcal(), baseline);
                    return new Current(active, rs.getString("review_id"), rs.getString("goal"), baseline,
                            confirmed, confirmed - baseline, rs.getDate("effective_date").toLocalDate(),
                            active ? energy.withConfirmedTarget(profile.result(), confirmed) : null,
                            active ? "用户已确认的目标版本。" : "档案或目标已变化，旧调整暂停生效。");
                }, owner);
        return rows.isEmpty() ? new Current(false, null, null, null, null, null, null, null,
                "尚无已确认的校准调整。") : rows.get(0);
    }

    List<HistoryItem> history(String owner) {
        List<Map.Entry<Review, String>> reviews = jdbc.query("""
                SELECT review_json,created_at FROM guest_energy_calibration_review WHERE token_hash=?
                ORDER BY created_at DESC LIMIT 30
                """, (rs, row) -> Map.entry(read(rs.getString(1), Review.class),
                        rs.getTimestamp(2).toLocalDateTime().toString()), owner);
        Map<String, String> decisions = new HashMap<>();
        List<Map.Entry<String, String>> events = jdbc.query("""
                SELECT review_id,action FROM guest_energy_target_event WHERE token_hash=? AND review_id IS NOT NULL
                ORDER BY created_at DESC
                """, (rs, row) -> Map.entry(rs.getString(1), rs.getString(2)), owner);
        events.forEach(event -> decisions.putIfAbsent(event.getKey(), event.getValue()));
        return reviews.stream().map(item -> new HistoryItem(item.getKey(),
                decisions.getOrDefault(item.getKey().id(), "PENDING"), item.getValue())).toList();
    }

    private Profile profile(String owner) {
        List<Profile> rows = jdbc.query("""
                SELECT version_no,profile_json,result_json FROM guest_energy_profile WHERE token_hash=?
                """, (rs, row) -> new Profile(rs.getInt(1),
                read(rs.getString(2), EnergyCalculationService.Input.class),
                read(rs.getString(3), EnergyCalculationService.Result.class)), owner);
        return rows.isEmpty() ? null : rows.get(0);
    }
    private StoredReview stored(String owner, String id, boolean lock) {
        List<StoredReview> rows = jdbc.query("""
                SELECT review_json,request_hash,profile_version,created_at FROM guest_energy_calibration_review
                WHERE token_hash=? AND id=?
                """ + (lock ? " FOR UPDATE" : ""), (rs, row) -> new StoredReview(
                read(rs.getString(1), Review.class), rs.getString(2), rs.getInt(3), rs.getTimestamp(4)), owner, id);
        return rows.isEmpty() ? null : rows.get(0);
    }
    private void lockOwner(String owner) {
        jdbc.query("SELECT token_hash FROM plan_guest WHERE token_hash=? FOR UPDATE",
                (rs, row) -> rs.getString(1), owner);
    }
    private Map<LocalDate, Day> index(List<Day> days, LocalDate start, LocalDate end) {
        Map<LocalDate, Day> result = new LinkedHashMap<>();
        for (Day day : days) {
            if (day == null || day.date() == null || day.date().isBefore(start) || day.date().isAfter(end))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "记录日期须在评估窗口内。");
            if (result.putIfAbsent(day.date(), day) != null)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "同一天存在重复记录，请核对后重试。");
            if (day.foods() != null && day.foods().size() > 100)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "每天最多核算 100 项食物。");
            if (day.trainingPerformance() != null && day.trainingPerformance().length() > 200)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "训练表现备注过长。");
            if (day.trainingKind() != null && !Set.of("UNRECORDED", "REST", "STRENGTH", "CARDIO", "MIXED").contains(day.trainingKind()))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "训练类型无效。");
            if (day.weightKg() != null && (day.weightKg().doubleValue() < 15 || day.weightKg().doubleValue() > 350)
                    || day.waistCm() != null && (day.waistCm().doubleValue() < 30 || day.waistCm().doubleValue() > 250)
                    || day.bodyFatPercent() != null && (day.bodyFatPercent().doubleValue() < 1 || day.bodyFatPercent().doubleValue() > 75)
                    || day.steps() != null && (day.steps() < 0 || day.steps() > 100000)
                    || day.activityMinutes() != null && (day.activityMinutes() < 0 || day.activityMinutes() > 1440))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "身体或活动记录超出有效范围。");
        }
        return result;
    }
    private void validateRequest(ReviewRequest request) {
        if (request == null || request.endDate() == null || request.days() == null || request.days().size() > 28
                || request.endDate().isAfter(LocalDate.now(LOCAL_ZONE))
                || request.endDate().isBefore(LocalDate.now(LOCAL_ZONE).minusDays(120)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择最近的有效观察周期。");
        if (request.plan() != null && (request.plan().planned() < 0 || request.plan().completed() < 0
                || request.plan().completed() > request.plan().planned()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "计划执行数量无效。");
        if (windowDays < 21 || windowDays > 28 || minCoveredRatio < .5 || minCoveredRatio > 1
                || densityLow <= 0 || densityHigh <= densityLow || maxAdjustmentKcal < 1 || maxAdjustmentKcal > 200)
            throw new IllegalStateException("动态校准参数配置无效。");
    }
    private static boolean hasObservation(Day day) {
        return day.weightKg() != null || day.activityMinutes() != null || day.steps() != null
                || day.foodLogComplete() || day.foods() != null && !day.foods().isEmpty();
    }
    private static void add(List<Double> list, BigDecimal number) {
        if (number != null) list.add(number.doubleValue());
    }
    private static Double change(List<Double> first, List<Double> last, int minimum) {
        return first.size() < minimum || last.size() < minimum ? null : r2(mean(last) - mean(first));
    }
    private static double mean(List<Double> values) {
        return values.stream().mapToDouble(Double::doubleValue).average().orElse(0);
    }
    private static double slope(List<Double> values) {
        double xMean = (values.size() - 1) / 2.0, yMean = mean(values), xy = 0, xx = 0;
        for (int i = 0; i < values.size(); i++) { xy += (i - xMean) * (values.get(i) - yMean); xx += (i - xMean) * (i - xMean); }
        return xy / xx;
    }
    private static double r1(double n) { return BigDecimal.valueOf(n).setScale(1, RoundingMode.HALF_UP).doubleValue(); }
    private static double r2(double n) { return BigDecimal.valueOf(n).setScale(2, RoundingMode.HALF_UP).doubleValue(); }
    private String write(Object value) {
        try { return json.writeValueAsString(value); }
        catch (JsonProcessingException impossible) { throw new IllegalStateException("校准记录无法序列化。", impossible); }
    }
    private <T> T read(String value, Class<T> type) {
        try { return json.readValue(value, type); }
        catch (JsonProcessingException corrupt) { throw new IllegalStateException("校准记录无法读取。", corrupt); }
    }
    private static String digest(String value) {
        try {
            return java.util.HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
}
