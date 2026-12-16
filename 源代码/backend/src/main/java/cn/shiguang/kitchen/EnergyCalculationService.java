package cn.shiguang.kitchen;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;

/** Deterministic adult estimates. No AI output is used as a numeric input. */
@Service
class EnergyCalculationService {
    static final String FORMULA_VERSION = "NASEM-2023-adult-TEE/MSJ-1990-REE/v1";
    static final String NASEM = "https://www.nationalacademies.org/read/26818/chapter/7";
    static final String MIFFLIN = "https://pubmed.ncbi.nlm.nih.gov/2305711/";
    static final String ISSN = "https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/";
    static final String AMDR = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html";

    record Input(Integer age, BigDecimal heightCm, BigDecimal weightKg, String formulaSex,
                 String activityLevel, Boolean sedentary, Integer averageSteps,
                 String dailyMovement, Integer workoutsPerWeek, Integer workoutMinutes,
                 String workoutType, String workoutIntensity, Boolean strengthTraining,
                 String special, String goal, BigDecimal targetWeightKg,
                 BigDecimal bodyFatPercent, BigDecimal waistCm) {}

    record Result(String status, String formulaVersion, String goal, String activityLevel,
                  String activityBasis, String confidence, Integer reeKcal, Integer tdeeKcal,
                  Integer tdeeLowKcal, Integer tdeeHighKcal, Integer targetKcal,
                  Integer proteinGrams, Integer carbGrams, Integer fatGrams, Integer fiberGrams,
                  Integer proteinReferenceWeightKg, List<String> notes, List<String> sources) {}

    /** Reallocate all macro targets after an explicitly confirmed small kcal change. */
    Result withConfirmedTarget(Result base, int targetKcal) {
        if (base == null || !"READY".equals(base.status()) || targetKcal < 1200 ||
                Math.abs(targetKcal - base.targetKcal()) > Math.min(100, Math.round(base.targetKcal() * .05f)))
            throw new IllegalArgumentException("确认目标不在允许的小幅调整范围内。");
        int protein = base.proteinGrams();
        int fat = rounded(targetKcal * .30 / 9);
        int carbs = rounded((targetKcal - protein * 4 - fat * 9) / 4.0);
        int fiber = rounded(targetKcal / 1000.0 * 14);
        if (carbs < 0) throw new IllegalArgumentException("营养目标无法分配。");
        List<String> notes = new ArrayList<>(base.notes());
        notes.add("已按用户确认的每日能量目标重新计算脂肪、碳水和膳食纤维；蛋白质仍按参考体重与目标计算。");
        return new Result(base.status(), base.formulaVersion(), base.goal(), base.activityLevel(),
                base.activityBasis(), base.confidence(), base.reeKcal(), base.tdeeKcal(),
                base.tdeeLowKcal(), base.tdeeHighKcal(), targetKcal,
                protein, carbs, fat, fiber, base.proteinReferenceWeightKg(), notes, base.sources());
    }

    Result calculate(Input in) {
        if (in == null) throw new IllegalArgumentException("请填写身体资料。");
        validate(in);
        List<String> notes = new ArrayList<>();
        String goal = in.goal() == null ? "BALANCE" : in.goal();
        String activity = activity(in);
        String basis = in.activityLevel() != null ? "用户选择的活动类别；并非实测 PAL"
                : activity == null ? "缺少活动信息" : "问卷初判：参考久坐、步数与运动，非实测 PAL";
        if (in.age() == null || in.heightCm() == null || in.weightKg() == null || activity == null) {
            notes.add("请补齐年龄、身高、体重和活动情况；不会从空白资料推断数值。");
            return empty("NEEDS_INPUT", goal, activity, basis, notes);
        }
        if (in.age() < 19) {
            notes.add("19 岁以下不使用本成人公式，也不自动生成减脂或增肌热量目标。");
            return empty("UNSUPPORTED", goal, activity, basis, notes);
        }
        if (in.special() == null) {
            notes.add("请确认是否存在孕期、哺乳期、照护或其他特殊情况；未确认前不生成通用能量目标。");
            return empty("NEEDS_INPUT", goal, activity, basis, notes);
        }
        if (in.special() != null && !"none".equals(in.special()) || "RECOVERY".equals(goal)) {
            notes.add("这一身体情况需要个体评估；这里不生成通用热量或高蛋白处方。");
            return empty("UNSUPPORTED", goal, activity, basis, notes);
        }
        if (in.formulaSex() == null || "undisclosed".equals(in.formulaSex())) {
            int male = tdee(in, "male", activity), female = tdee(in, "female", activity);
            notes.add("未提供公式所需生理参数，仅展示两套成人公式结果的范围；不自动设置摄入目标。");
            notes.add("预测模型主要基于美国和加拿大资料，个体实际消耗可能不同。");
            return new Result("RANGE_ONLY", FORMULA_VERSION, goal, activity, basis, "LOW", null, null,
                    Math.min(male, female), Math.max(male, female), null, null, null, null, null,
                    null, notes, sources());
        }
        int ree = ree(in), tdee = tdee(in, in.formulaSex(), activity);
        double bmi = in.weightKg().doubleValue() / Math.pow(in.heightCm().doubleValue() / 100, 2);
        if ("WEIGHT".equals(goal) && (bmi < 18.5 || in.targetWeightKg() != null
                && in.targetWeightKg().compareTo(in.weightKg()) >= 0)) {
            notes.add("当前资料不适合自动建立减重缺口；请重新核对目标体重或咨询专业人员。");
            return new Result("UNSUPPORTED", FORMULA_VERSION, goal, activity, basis, "LOW", ree, tdee,
                    null, null, null, null, null, null, null, null, notes, sources());
        }
        int target = tdee;
        if ("WEIGHT".equals(goal)) {
            target = rounded(tdee * 0.90);
            if (target < 1200) {
                notes.add("计算出的初始摄入值偏低，暂停自动设置减脂目标；1200 千卡仅是本产品的保守拦截规则，不是个人医学下限。");
                return new Result("UNSUPPORTED", FORMULA_VERSION, goal, activity, basis, "LOW", ree, tdee,
                        null, null, null, null, null, null, null, null, notes, sources());
            }
            notes.add("减脂先以预测总消耗约 10% 的温和缺口起步，不据此预测达标日期。");
        }
        boolean regularStrength = Boolean.TRUE.equals(in.strengthTraining()) &&
                in.workoutsPerWeek() != null && in.workoutsPerWeek() >= 2;
        if ("FITNESS".equals(goal)) {
            if (regularStrength) {
                target = rounded(tdee * 1.05);
                notes.add("记录了规律力量训练，先参考约 5% 的小幅能量盈余；睡眠和训练同样重要。");
            } else notes.add("尚未记录规律力量训练，先按维持能量安排；增加蛋白质本身不等于增肌。");
        }
        int referenceWeight = rounded(Math.min(in.weightKg().doubleValue(),
                bmi >= 30 ? 25 * Math.pow(in.heightCm().doubleValue() / 100, 2) : in.weightKg().doubleValue()));
        if (referenceWeight < rounded(in.weightKg().doubleValue()))
            notes.add("当前体重对应 BMI 较高，蛋白质先按 BMI 25 的参考体重估算，非个人处方。");
        double proteinFactor = "FITNESS".equals(goal) && regularStrength ? 1.6
                : "WEIGHT".equals(goal) ? 1.2 : 0.8;
        int protein = rounded(referenceWeight * proteinFactor);
        int fat = rounded(target * 0.30 / 9);
        int carbs = rounded((target - protein * 4 - fat * 9) / 4.0);
        int fiber = rounded(target / 1000.0 * 14);
        if (carbs < 0 || fat < 0 || protein * 4 + fat * 9 > target)
            throw new IllegalStateException("营养目标无法分配，请核对输入范围。");
        double carbShare = carbs * 4.0 / target, fatShare = fat * 9.0 / target;
        if (carbShare < 0.45 || carbShare > 0.65 || fatShare < 0.20 || fatShare > 0.35)
            notes.add("该目标的宏量营养比例超出一般成人参考范围，需人工核对，未自动调整数值。");
        notes.add("REE 为静息消耗预测；NASEM 公式直接预测每日总消耗，没有再次乘活动系数。");
        notes.add("食物记录与菜谱营养只有在有可核对成分和份量时才会计入实际摄入。");
        notes.add("模型主要基于美国和加拿大人群，结果仅作初始估计；可结合长期记录调整。");
        String confidence = in.activityLevel() == null ? "LOW" : "MEDIUM";
        return new Result("READY", FORMULA_VERSION, goal, activity, basis, confidence, ree, tdee,
                null, null, target, protein, carbs, fat, fiber, referenceWeight, notes, sources());
    }

    private static void validate(Input in) {
        if (in.age() != null && (in.age() < 1 || in.age() > 120)) bad("年龄需在 1～120 岁。");
        range(in.heightCm(), 80, 260, "身高"); range(in.weightKg(), 15, 350, "体重");
        range(in.targetWeightKg(), 15, 350, "目标体重"); range(in.bodyFatPercent(), 1, 75, "体脂率");
        range(in.waistCm(), 30, 250, "腰围");
        oneOf(in.formulaSex(), "undisclosed", "male", "female");
        oneOf(in.activityLevel(), "INACTIVE", "LOW_ACTIVE", "ACTIVE", "VERY_ACTIVE");
        oneOf(in.dailyMovement(), "LOW", "MEDIUM", "HIGH");
        oneOf(in.workoutType(), "NONE", "STRENGTH", "CARDIO", "MIXED");
        oneOf(in.workoutIntensity(), "LOW", "MEDIUM", "HIGH");
        oneOf(in.special(), "none", "pregnant", "nursing", "care", "other");
        oneOf(in.goal(), "WEIGHT", "FITNESS", "MAINTAIN", "BALANCE", "RECOVERY");
        integerRange(in.averageSteps(), 0, 100000, "日均步数");
        integerRange(in.workoutsPerWeek(), 0, 14, "每周运动次数");
        integerRange(in.workoutMinutes(), 0, 600, "每次运动分钟数");
    }
    private static void bad(String reason) { throw new IllegalArgumentException(reason); }
    private static void range(BigDecimal value, int low, int high, String label) {
        if (value != null && (value.doubleValue() < low || value.doubleValue() > high)) bad(label + "超出有效范围。");
    }
    private static void integerRange(Integer value, int low, int high, String label) {
        if (value != null && (value < low || value > high)) bad(label + "超出有效范围。");
    }
    private static void oneOf(String value, String... allowed) {
        if (value == null) return;
        for (String item : allowed) if (item.equals(value)) return;
        bad("选择项无效。");
    }
    private static int rounded(double value) { return BigDecimal.valueOf(value).setScale(0, RoundingMode.HALF_UP).intValue(); }
    private static String activity(Input in) {
        if (in.activityLevel() != null) return in.activityLevel();
        if (in.sedentary() == null && in.averageSteps() == null && in.dailyMovement() == null
                && in.workoutsPerWeek() == null) return null;
        int steps = in.averageSteps() == null ? 0 : in.averageSteps();
        int workouts = in.workoutsPerWeek() == null ? 0 : in.workoutsPerWeek();
        if (steps >= 14000 && workouts >= 5 && "HIGH".equals(in.dailyMovement())) return "VERY_ACTIVE";
        if (steps >= 9000 && workouts >= 3 || steps >= 12000) return "ACTIVE";
        if (Boolean.TRUE.equals(in.sedentary()) && steps < 4000 && workouts == 0) return "INACTIVE";
        return "LOW_ACTIVE";
    }
    private static int ree(Input in) {
        return rounded(10 * in.weightKg().doubleValue() + 6.25 * in.heightCm().doubleValue()
                - 5 * in.age() + ("male".equals(in.formulaSex()) ? 5 : -161));
    }
    private static int tdee(Input in, String sex, String activity) {
        double[] c = switch (sex + ":" + activity) {
            case "male:INACTIVE" -> new double[]{753.07, -10.83, 6.50, 14.10};
            case "male:LOW_ACTIVE" -> new double[]{581.47, -10.83, 8.30, 14.94};
            case "male:ACTIVE" -> new double[]{1004.82, -10.83, 6.52, 15.91};
            case "male:VERY_ACTIVE" -> new double[]{-517.88, -10.83, 15.61, 19.11};
            case "female:INACTIVE" -> new double[]{584.90, -7.01, 5.72, 11.71};
            case "female:LOW_ACTIVE" -> new double[]{575.77, -7.01, 6.60, 12.14};
            case "female:ACTIVE" -> new double[]{710.25, -7.01, 6.54, 12.34};
            case "female:VERY_ACTIVE" -> new double[]{511.83, -7.01, 9.07, 12.56};
            default -> throw new IllegalArgumentException("公式参数或活动类别无效。");
        };
        return rounded(c[0] + c[1] * in.age() + c[2] * in.heightCm().doubleValue()
                + c[3] * in.weightKg().doubleValue());
    }
    private static List<String> sources() { return List.of(NASEM, MIFFLIN, ISSN, AMDR); }
    private static Result empty(String status, String goal, String activity, String basis, List<String> notes) {
        return new Result(status, FORMULA_VERSION, goal, activity, basis, "LOW", null, null,
                null, null, null, null, null, null, null, null, notes, sources());
    }
}
