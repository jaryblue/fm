/**
 * 决策层：持球效用 AI + 鲜明战术风格驱动 + 无球接应/压迫协调
 */
import { PITCH, TACTICAL_PRESETS, } from './types';
import { clamp, FORMATIONS, getDefenseSystem, getDynamicAnchor, toRelativeX } from './formations';
import { dist2D } from './physics';
import { computeShotXG, evaluatePassCompletion, evaluateXT, getOffsideLineX, } from './evaluator';
import { TRAIT_ID } from './traitIds';
const WIDE_ROLES = new Set(['LW', 'RW', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB']);
function roleToLine(role) {
    if (role === 'GK')
        return 'GK';
    if (role === 'CB' || role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB')
        return 'DEF';
    if (role === 'ST' || role === 'LW' || role === 'RW')
        return 'ATT';
    return 'MID';
}
function isInTargetFlank(y, flank) {
    if (flank === 'left')
        return y < 24;
    if (flank === 'right')
        return y > 44;
    return y >= 20 && y <= 48;
}
/**
 * 持球人效用决策：统一在预期收益下比较 射门 / 传球 / 盘带
 */
export function decideOnBall(holder, attackDir, style, players, ball, mods) {
    const preset = TACTICAL_PRESETS[style];
    const relX = toRelativeX(holder.pos.x, attackDir);
    const currentXT = evaluateXT(holder.pos, attackDir);
    // 预计算持球人受压迫距离，区分“无压迫后场横传”与“受压安全转移”
    let nearestOppDist = 99;
    for (const opp of players) {
        if (opp.team === holder.team || opp.redCard)
            continue;
        const dOpp = dist2D(holder.pos, opp.pos);
        if (dOpp < nearestOppDist)
            nearestOppDist = dOpp;
    }
    const isUnpressured = nearestOppDist >= 5.5;
    const isBackPivotHolder = holder.role === 'CB' || holder.role === 'CDM';
    const teamHasWideAttacker = players.some(p => p.team === holder.team && !p.redCard && (p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM' || p.role === 'LWB' || p.role === 'RWB'));
    // 门将持球：优先短传给禁区外/边路安全接应点，或长传找中前场（绝不往有对手逼抢的禁区内乱传）
    if (holder.role === 'GK') {
        const mates = players
            .filter(p => p.team === holder.team && p.id !== holder.id && !p.redCard)
            .sort((a, b) => dist2D(holder.pos, a.pos) - dist2D(holder.pos, b.pos));
        if (style === 'counter') {
            const safeCounterLong = mates.find(m => {
                const d = dist2D(holder.pos, m.pos);
                return d > 26 && d < 56 && evaluatePassCompletion(holder, m, players, true) > 0.52;
            });
            if (safeCounterLong)
                return { type: 'pass', target: safeCounterLong, passType: 'long' };
        }
        if (mods?.gkQuickLaunch) {
            const safeLong = mates.find(m => {
                const d = dist2D(holder.pos, m.pos);
                return d > 26 && d < 52 && evaluatePassCompletion(holder, m, players, true) > 0.62;
            });
            if (safeLong)
                return { type: 'pass', target: safeLong, passType: 'long' };
        }
        // 现代足球门将优先在 10~30m 内找中卫或空当边后卫短传出球（激活 CB 后场参与度）
        const nearBuildup = mates.filter(m => (m.role === 'CB' || m.role === 'LB' || m.role === 'RB' || m.role === 'LWB' || m.role === 'RWB') && dist2D(holder.pos, m.pos) <= 30);
        const orderedMates = [...nearBuildup, ...mates.filter(m => !nearBuildup.includes(m))];
        for (const m of orderedMates) {
            const d = dist2D(holder.pos, m.pos);
            if (d < 10)
                continue; // 避免在禁区内极近距离短传造成弹球
            const oppNear = players.some(o => o.team !== holder.team && !o.redCard && dist2D(o.pos, m.pos) < 5);
            if (oppNear)
                continue;
            const prob = evaluatePassCompletion(holder, m, players, false);
            if (prob > 0.62) {
                return { type: 'pass', target: m, passType: d > 25 ? 'long' : 'short', patternTag: 'short_combo' };
            }
        }
        const forwardMate = mates[mates.length - 1] || mates[0];
        return { type: 'pass', target: forwardMate, passType: 'long' };
    }
    let bestScore = -Infinity;
    let bestAction = null;
    // 1. 评估射门（常态 27m 内才评估射门，远射特化可扩至 29m；禁区内强激励、20m+ 抑制盲目远射）
    const goalX = attackDir === 1 ? PITCH.LENGTH : 0;
    const distToGoal = dist2D(holder.pos, { x: goalX, y: PITCH.GOAL_Y });
    const longShotDelta = clamp(mods?.longShotBias ?? 0, -0.10, 0.14);
    const maxShootDist = longShotDelta > 0.03 ? 29 : 27;
    const minShootXG = 0.030;
    if (distToGoal < maxShootDist) {
        const xG = computeShotXG(holder, attackDir, players);
        const isWideAttacker = holder.role === 'LW' || holder.role === 'RW' || holder.role === 'LM' || holder.role === 'RM';
        const isMidCrasher = holder.role === 'CM' || holder.role === 'CDM';
        const isAttacker = holder.role === 'ST' ||
            holder.role === 'CAM' ||
            isWideAttacker ||
            (isMidCrasher && relX > 66);
        // 中卫除非门前近距离争顶/补射(<12m)，否则极少主动起脚远射
        const roleShootMul = holder.role === 'CB' ? (distToGoal < 12 ? 0.95 : 0.42) :
            isAttacker ? 1.24 : 0.85;
        const boxBonus = distToGoal < 12 ? 0.46 :
            distToGoal < 17 ? 0.34 :
                distToGoal < 21 ? 0.06 : -0.18;
        // 战术驱动内切起脚与边锋/边前卫肋部抢点射门
        const inCentralOrHalfSpace = Math.abs(holder.pos.y - PITCH.HALF_Y) < 20;
        const wingCutInBonus = isWideAttacker && relX >= 68 && inCentralOrHalfSpace
            ? style === 'tiki_taka' ? 0.34
                : style === 'gegenpress' ? 0.32
                    : style === 'counter' ? 0.28
                        : style === 'wing_play' ? 0.42
                            : 0.28
            : isWideAttacker && relX >= 74 && !inCentralOrHalfSpace && style !== 'wing_play' && holder.role !== 'LM' && holder.role !== 'RM'
                ? -0.10
                : 0;
        const stBoxFinishBonus = holder.role === 'ST' && distToGoal < 19 ? 0.12 : 0;
        const midCrashBonus = (holder.role === 'CAM' || isMidCrasher) && relX >= 68
            ? (style === 'tiki_taka' || style === 'gegenpress' ? 0.26 : 0.20)
            : 0;
        const stSoloTrim = holder.role === 'ST' && distToGoal > 14 ? -0.10 : 0;
        const styleLongShotTrim = longShotDelta <= 0.04
            ? (style === 'tiki_taka' && distToGoal >= 17.5 ? -0.24 : style === 'gegenpress' && distToGoal >= 18.5 ? -0.18 : 0)
            : 0;
        const longShotMod = (distToGoal >= 18 ? longShotDelta : 0) + styleLongShotTrim;
        const dutyShootBonus = holder.duty === 'poacher' ? 0.20 :
            holder.duty === 'inside_forward' ? 0.22 :
                holder.duty === 'target_man' ? 0.10 :
                    holder.duty === 'false_nine' || holder.duty === 'regista' ? -0.10 : 0;
        const gkExploitBonus = mods?.scoutExploit?.targetLines.includes('GK') && distToGoal >= 18 && distToGoal <= 25
            ? 0.11 * clamp(mods.scoutExploit.potency ?? 1.0, 0.5, 1.5)
            : 0;
        const shootScore = (0.20 + xG * 3.8 + boxBonus) * preset.shootBias * roleShootMul + longShotMod + wingCutInBonus + midCrashBonus + stSoloTrim + stBoxFinishBonus + dutyShootBonus + gkExploitBonus;
        if (xG >= minShootXG && shootScore > bestScore) {
            bestScore = shootScore;
            bestAction = { type: 'shoot', xG };
        }
    }
    // 2. 评估传球给每名未明显越位的队友
    const offsideX = getOffsideLineX(holder.team, attackDir, players);
    const teammates = players.filter(p => p.team === holder.team && p.id !== holder.id && !p.redCard);
    for (const mate of teammates) {
        const isDeepOffside = !mods?.bypassOffside &&
            mate.role !== 'GK' &&
            (attackDir === 1 ? mate.pos.x > offsideX + 2.2 : mate.pos.x < offsideX - 2.2);
        if (isDeepOffside)
            continue;
        const d = dist2D(holder.pos, mate.pos);
        if (d < 3.5)
            continue;
        const mateRelX = toRelativeX(mate.pos.x, attackDir);
        const holderWide = holder.pos.y < 21.5 || holder.pos.y > PITCH.WIDTH - 21.5;
        const crossMinX = style === 'wing_play' || (mods?.crossBias ?? 0) > 0.03 ? 56 : 60;
        const crossMateMinX = style === 'wing_play' || (mods?.crossBias ?? 0) > 0.03 ? 72 : 76;
        const isBylineCross = relX >= 81 &&
            holderWide &&
            Math.abs(mate.pos.y - PITCH.HALF_Y) < 16 &&
            mateRelX >= 82;
        const isEarlyCross = relX >= crossMinX &&
            relX < 81 &&
            holderWide &&
            Math.abs(mate.pos.y - PITCH.HALF_Y) < 18 &&
            mateRelX >= crossMateMinX &&
            mateRelX - relX >= 8;
        const isCross = isBylineCross || isEarlyCross;
        const isCutback = relX >= 80 &&
            holderWide &&
            mateRelX >= 72 &&
            mateRelX <= 88 &&
            Math.abs(mate.pos.y - PITCH.HALF_Y) < 16 &&
            mate.role !== 'CB' &&
            mate.role !== 'GK';
        const mateWideFlank = mate.pos.y < 19 || mate.pos.y > PITCH.WIDTH - 19 || WIDE_ROLES.has(mate.role);
        const dyFlankSwitch = Math.abs(mate.pos.y - holder.pos.y);
        const isFlankSwitch = !isCross &&
            !isCutback &&
            relX >= 36 &&
            mateRelX >= relX - 4 &&
            dyFlankSwitch >= 26 &&
            mateWideFlank &&
            mate.role !== 'GK' &&
            mate.role !== 'CB';
        const isThrough = !isCutback &&
            !isFlankSwitch &&
            mateRelX - relX > 10 &&
            mateRelX > 58 &&
            d > 13;
        const passType = isCross ? 'cross' : isFlankSwitch && d > 22 ? 'long' : isThrough ? 'through' : d > 26 ? 'long' : 'short';
        const isLofted = passType === 'cross' || passType === 'long';
        const rawComp = evaluatePassCompletion(holder, mate, players, isLofted);
        const pComp = style === 'tiki_taka' && passType === 'short' ? Math.min(0.98, rawComp + 0.08) : rawComp;
        const mateXT = evaluateXT(mate.pos, attackDir);
        // 向前推进奖励 + 各风格鲜明传球偏好
        const progressGain = (mateRelX - relX) / 105;
        let styleBias = progressGain * (preset.directness - 0.35) * 0.32;
        if (style === 'tiki_taka') {
            if (relX < 74 && passType === 'short' && d < 22)
                styleBias += progressGain > 0 ? 0.18 : 0.06;
            if (passType === 'long')
                styleBias -= 0.16;
            if (isCross)
                styleBias -= 0.12;
            if (relX > 66 && progressGain > 0.04 && passType === 'through')
                styleBias += 0.12;
        }
        else if (style === 'wing_play') {
            const mateWide = mate.pos.y < 19 || mate.pos.y > PITCH.WIDTH - 19 || WIDE_ROLES.has(mate.role);
            const isTrueWideHolder = holder.role === 'LW' || holder.role === 'RW' || holder.role === 'LM' || holder.role === 'RM' || holder.role === 'LWB' || holder.role === 'RWB';
            if (relX < 56 && mateWide && mateRelX >= relX - 2)
                styleBias += teamHasWideAttacker ? 0.12 : 0.04;
            if (isBylineCross) {
                styleBias += isTrueWideHolder ? 0.28 : teamHasWideAttacker ? 0.22 : 0.14;
            }
            else if (isCutback) {
                styleBias += isTrueWideHolder ? 0.22 : teamHasWideAttacker ? 0.16 : 0.10;
            }
            else if (isEarlyCross) {
                styleBias += isTrueWideHolder ? 0.24 : teamHasWideAttacker ? 0.18 : 0.12;
            }
        }
        else if (style === 'counter') {
            if ((passType === 'through' || passType === 'long') && progressGain > 0.12 && pComp >= 0.56)
                styleBias += 0.22;
            else if (passType === 'short' && progressGain > 0.06 && pComp >= 0.68)
                styleBias += 0.08;
            if (progressGain < 0)
                styleBias -= 0.12;
        }
        else if (style === 'park_bus') {
            if (progressGain > 0.08)
                styleBias += 0.14;
            if (relX < 40 && passType === 'long' && progressGain > 0.18)
                styleBias += 0.12;
            if (relX < 44 && progressGain <= 0)
                styleBias -= 0.12;
        }
        else if (style === 'gegenpress') {
            if (progressGain > 0.05 && (passType === 'through' || passType === 'short'))
                styleBias += 0.12;
            if (isCross)
                styleBias -= 0.06;
        }
        const crossMul = holder.goldTraits?.includes(TRAIT_ID.WHIPPED_CROSS) ? 2 : 1;
        const throughMul = holder.goldTraits?.includes(TRAIT_ID.KILLER_PASS) ? 2 : 1;
        const wingTraitBonus = isCross && holder.traits?.includes(TRAIT_ID.WHIPPED_CROSS) ? 0.10 * crossMul : 0;
        const throughTraitBonus = isThrough && holder.traits?.includes(TRAIT_ID.KILLER_PASS) ? 0.12 * throughMul : 0;
        const dutyPassBonus = (holder.duty === 'false_nine' || holder.duty === 'regista') && (passType === 'short' || passType === 'through') ? 0.12 :
            holder.duty === 'classic_winger' && isCross ? 0.15 :
                holder.duty === 'wing_back' && isCross ? 0.12 : 0;
        // 仅在推进与组织阶段应用传球偏好，避免在射门区压制起脚
        const passBiasScale = relX < 76 ? 1.0 : 0.25;
        const modPassBias = passBiasScale * (passType === 'through' ? clamp(mods?.throughPassBias ?? 0, -0.10, 0.14) :
            passType === 'cross' ? clamp(mods?.crossBias ?? 0, -0.10, 0.14) :
                passType === 'short' ? clamp(mods?.shortPassBias ?? 0, -0.10, 0.14) : 0);
        const dxRelBack = mateRelX - relX;
        const dyAbsBack = Math.abs(mate.pos.y - holder.pos.y);
        const antiPingPong = ball.lastPasserId === mate.id
            ? (relX < 58 && dxRelBack < 5
                ? -0.32
                : relX >= 64
                    ? -0.26
                    : -0.14)
            : 0;
        const avoidGK = mate.role === 'GK'
            ? (style === 'tiki_taka' ? -0.06 : -0.16) + (isUnpressured && relX > 18 ? -0.10 : 0)
            : 0;
        // 激活边卫/中场后场出球，取消无条件 CB->CB 奖励并接入连续横传惩罚
        const isFBTarget = mate.role === 'LB' || mate.role === 'RB' || mate.role === 'LWB' || mate.role === 'RWB';
        const isBackBuildupHolder = holder.role === 'CB' || holder.role === 'CDM' || holder.role === 'CM';
        let mateNearestOpp = 99;
        for (const opp of players) {
            if (opp.team === holder.team || opp.redCard)
                continue;
            const dOpp = dist2D(opp.pos, mate.pos);
            if (dOpp < mateNearestOpp)
                mateNearestOpp = dOpp;
        }
        const mateOpen = mateNearestOpp >= 4.2;
        const fbOutletBonus = isFBTarget && relX < 62 && dxRelBack >= -6 && pComp > 0.58
            ? (isBackBuildupHolder ? 0.36 : 0.24)
            : (holder.role === 'CB' && mate.role === 'CB' && relX < 56
                ? (nearestOppDist < 3.8 ? 0.08 : style === 'tiki_taka' ? -0.05 : -0.08)
                : 0) +
                ((mate.role === 'CM' || mate.role === 'CDM') && relX < 64 && dxRelBack >= 0 && pComp > 0.64 ? 0.14 : 0);
        const backStreak = ball.backPassStreak ?? 0;
        let backfieldLateralPenalty = 0;
        let backfieldProgressBonus = 0;
        if (relX < 52 && backStreak >= 2) {
            if (dxRelBack < 6) {
                backfieldLateralPenalty += Math.max(-0.54, -0.18 * (backStreak - 1));
            }
            else if (dxRelBack >= 10 && pComp >= 0.58 && mate.role !== 'GK' && mate.role !== 'CB') {
                backfieldProgressBonus += 0.16;
            }
        }
        if (isBackPivotHolder && relX < 56) {
            if ((mate.role === 'CB' || mate.role === 'CDM') && dxRelBack < 5 && isUnpressured && backStreak < 2) {
                const basePen = holder.role === 'CB' && mate.role === 'CB' ? -0.10 : -0.07;
                backfieldLateralPenalty += style === 'tiki_taka' ? basePen * 0.65 : basePen;
            }
            if ((isFBTarget || WIDE_ROLES.has(mate.role)) && dxRelBack >= 2 && dyAbsBack >= 14 && pComp >= 0.58) {
                backfieldProgressBonus += 0.10;
            }
        }
        let scoutPassBonus = 0;
        if (mods?.scoutExploit) {
            const ex = mods.scoutExploit;
            const pot = clamp(ex.potency ?? 1.0, 0.5, 1.5);
            const matchesTargetPlayer = ex.targetPlayerIds.length > 0 &&
                players.some(op => op.team !== holder.team && !op.redCard && ex.targetPlayerIds.includes(op.id) && dist2D(op.pos, mate.pos) < 10);
            const matchesFlank = !!ex.targetFlank && isInTargetFlank(mate.pos.y, ex.targetFlank) && mateRelX >= relX - 2;
            if (matchesTargetPlayer)
                scoutPassBonus += 0.14 * pot;
            else if (matchesFlank)
                scoutPassBonus += 0.11 * pot;
            if (ex.targetLines.includes('DEF') && (isThrough || (passType === 'long' && dxRelBack >= 14))) {
                scoutPassBonus += 0.09 * pot;
            }
        }
        const wideFeedBonus = relX >= 42 &&
            relX < 74 &&
            (mate.role === 'LW' || mate.role === 'RW' || mate.role === 'LM' || mate.role === 'RM') &&
            dxRelBack >= 2 &&
            dyAbsBack >= 10 &&
            pComp >= 0.58
            ? 0.07
            : 0;
        const isTrueWideTarget = mate.role === 'LW' || mate.role === 'RW' || mate.role === 'LM' || mate.role === 'RM' || mate.role === 'LWB' || mate.role === 'RWB';
        const flankSwitchBonus = isFlankSwitch && mateOpen
            ? (style === 'wing_play'
                ? (isTrueWideTarget ? 0.28 : 0.14) + (nearestOppDist < 4.5 ? 0.10 : 0)
                : (isTrueWideTarget && relX >= 45 && nearestOppDist < 4.5 ? 0.12 : 0))
            : 0;
        const bypassThroughBonus = mods?.bypassOffside && (isThrough || (dxRelBack >= 8 && mateRelX >= 58)) ? 0.14 : 0;
        const skipLinePenalty = (holder.role === 'CB' || holder.role === 'CDM') &&
            relX < 44 &&
            mate.role === 'ST' &&
            mateRelX > 66 &&
            style !== 'counter' &&
            style !== 'park_bus'
            ? -0.22
            : 0;
        // 前场三区(relX>=68)：豁免“下底倒三角回传”，鼓励下底传中、45°斜传与中路肋部穿插
        let finalThirdMod = 0;
        if (isCutback) {
            finalThirdMod = style === 'tiki_taka' || style === 'gegenpress' || style === 'wing_play' ? 0.48 : 0.42;
        }
        else if (isFlankSwitch && mateOpen) {
            finalThirdMod = style === 'wing_play' ? 0.12 : 0.04;
        }
        else if (relX >= 68) {
            const dxRel = mateRelX - relX;
            if (dxRel < -3.5) {
                finalThirdMod = -0.19;
            }
            else if (Math.abs(dxRel) <= 3.5 && mateRelX < 84) {
                finalThirdMod = style === 'tiki_taka' ? 0.05 : -0.13;
            }
            else if (dxRel > 4 && mateRelX >= 76) {
                finalThirdMod = 0.11;
            }
            if (isBylineCross)
                finalThirdMod += 0.46;
            else if (isEarlyCross)
                finalThirdMod += (style === 'counter' || style === 'park_bus' || style === 'wing_play' ? 0.36 : 0.25);
            if (isThrough && mateRelX >= 74)
                finalThirdMod += 0.10;
        }
        const passScore = pComp * (mateXT + 0.14) -
            (1 - pComp) * 0.18 +
            styleBias +
            modPassBias +
            wingTraitBonus +
            throughTraitBonus +
            dutyPassBonus +
            fbOutletBonus +
            backfieldLateralPenalty +
            backfieldProgressBonus +
            wideFeedBonus +
            flankSwitchBonus +
            scoutPassBonus +
            bypassThroughBonus +
            skipLinePenalty +
            antiPingPong +
            avoidGK +
            finalThirdMod;
        const patternTag = isBylineCross ? 'byline_cross' :
            isEarlyCross ? 'early_cross' :
                isCutback ? 'cutback' :
                    isFlankSwitch ? 'long_switch' :
                        isThrough ? 'through_ball' :
                            passType === 'long' ? 'long_switch' : 'short_combo';
        if (passScore > bestScore) {
            bestScore = passScore;
            bestAction = { type: 'pass', target: mate, passType, patternTag };
        }
    }
    // 3. 评估盘带推进
    const dribbleStep = 8;
    const isWidePlayer = WIDE_ROLES.has(holder.role);
    const isTrueWingAttacker = holder.role === 'LW' || holder.role === 'RW' || holder.role === 'LM' || holder.role === 'RM';
    const isWingBack = holder.role === 'LWB' || holder.role === 'RWB' || holder.role === 'LB' || holder.role === 'RB';
    const hugWingY = style === 'wing_play' && isTrueWingAttacker && relX >= 60
        ? (holder.pos.y < PITCH.HALF_Y ? 5.8 : -5.8)
        : style === 'wing_play' && isWingBack && relX < 80
            ? (holder.pos.y < PITCH.HALF_Y ? -1.4 : 1.4)
            : style === 'wing_play' && isTrueWingAttacker && relX < 60
                ? (holder.pos.y < PITCH.HALF_Y ? -1.4 : 1.4)
                : isWidePlayer && relX >= 58 && (style === 'tiki_taka' || style === 'gegenpress' || style === 'balanced')
                    ? (holder.pos.y < PITCH.HALF_Y ? 5.2 : -5.2)
                    : isWidePlayer && relX >= 64
                        ? (holder.pos.y < PITCH.HALF_Y ? 4.4 : -4.4)
                        : holder.pos.y < 16
                            ? 3.5
                            : holder.pos.y > PITCH.WIDTH - 16
                                ? -3.5
                                : 0;
    const dribbleTarget = {
        x: clamp(holder.pos.x + attackDir * dribbleStep, 4, PITCH.LENGTH - 4),
        y: clamp(holder.pos.y + hugWingY + (Math.random() - 0.5) * 3, 4, PITCH.WIDTH - 4),
    };
    let nearestFrontOpp = 99;
    for (const opp of players) {
        if (opp.team === holder.team || opp.redCard)
            continue;
        const forwardDist = (opp.pos.x - holder.pos.x) * attackDir;
        const lateralDist = Math.abs(opp.pos.y - holder.pos.y);
        if (forwardDist > -1 && forwardDist < 10 && lateralDist < 4.5) {
            const d = dist2D(holder.pos, opp.pos);
            if (d < nearestFrontOpp)
                nearestFrontOpp = d;
        }
    }
    const dribbleXT = evaluateXT(dribbleTarget, attackDir);
    const dribbleSkill = holder.attributes.dribbling / 99;
    const spaceBonus = nearestFrontOpp > 7.5 ? 0.12 : nearestFrontOpp < 3.2 ? -0.22 : -0.01;
    const finalThirdDriveBonus = relX >= 62 && relX < 88 && nearestFrontOpp > 3.5 && holder.role !== 'CB' ? 0.12 : 0;
    const isFBHolder = holder.role === 'LB' || holder.role === 'RB' || holder.role === 'LWB' || holder.role === 'RWB';
    const roleDribbleBias = holder.role === 'LW' || holder.role === 'RW' || holder.role === 'CAM' ||
        ((holder.role === 'LM' || holder.role === 'RM' || isFBHolder) && relX < 74)
        ? (isFBHolder && nearestFrontOpp > 4.2 ? 0.15 : 0.08)
        : holder.role === 'CB'
            ? (relX < 42 && nearestFrontOpp > 9.0 ? -0.02 : -0.18)
            : holder.role === 'CDM'
                ? -0.18
                : -0.05;
    const styleDribbleBias = style === 'tiki_taka' ? -0.05 :
        style === 'wing_play' ? (isTrueWingAttacker ? 0.18 : (holder.role === 'LWB' || holder.role === 'RWB') ? 0.12 : isWingBack ? 0.05 : 0) :
            style === 'counter' && relX > 45 && nearestFrontOpp > 6 ? 0.10 : 0;
    let scoutDribbleBonus = 0;
    if (mods?.scoutExploit) {
        const ex = mods.scoutExploit;
        const pot = clamp(ex.potency ?? 1.0, 0.5, 1.5);
        const flankHit = !!ex.targetFlank && isInTargetFlank(dribbleTarget.y, ex.targetFlank);
        const weakDefInFront = ex.targetPlayerIds.length > 0 &&
            players.some(opp => {
                if (opp.team === holder.team || opp.redCard || !ex.targetPlayerIds.includes(opp.id))
                    return false;
                const fDist = (opp.pos.x - holder.pos.x) * attackDir;
                return fDist > 0 && fDist < 10 && Math.abs(opp.pos.y - holder.pos.y) < 5;
            });
        if (flankHit || weakDefInFront)
            scoutDribbleBonus = 0.11 * pot;
    }
    const dribbleScore = (currentXT * 0.35 + dribbleXT * 0.58) * (0.68 + dribbleSkill * 0.30) +
        spaceBonus +
        finalThirdDriveBonus +
        roleDribbleBias +
        styleDribbleBias +
        scoutDribbleBonus;
    if (!bestAction || dribbleScore > bestScore) {
        bestAction = { type: 'dribble', targetPos: dribbleTarget };
    }
    return bestAction;
}
/**
 * 更新所有无球球员的移动目标
 */
export function updateOffBallTargets(players, ball, homeDir, homeStyle, awayStyle, homeFormation, awayFormation, homeMods, awayMods) {
    const holder = ball.holderId ? players.find(p => p.id === ball.holderId) : null;
    const ballTeam = holder ? holder.team : ball.lastTouchTeam;
    // 0. 无主球状态：双方各自按预测落点选出第一追球手（禁区内最近可由门将出击），跳过 shouldCBHold / 阻尼
    const loosePrimaryChasers = new Set();
    const looseSupportChasers = new Set();
    const looseTarget = {
        x: clamp(ball.pos.x + ball.vel.x * 0.45, 2, PITCH.LENGTH - 2),
        y: clamp(ball.pos.y + ball.vel.y * 0.45, 2, PITCH.WIDTH - 2),
    };
    if (ball.mode === 'loose') {
        for (const side of ['home', 'away']) {
            const sideDir = side === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
            const inOwnBox = toRelativeX(looseTarget.x, sideDir) <= PITCH.PENALTY_BOX_DEPTH &&
                Math.abs(looseTarget.y - PITCH.GOAL_Y) <= PITCH.PENALTY_BOX_HALF_W;
            const candidates = players
                .filter(p => p.team === side && !p.redCard && (inOwnBox || p.role !== 'GK'))
                .sort((a, b) => (dist2D(a.pos, looseTarget) + (a.stunTicks > 0 ? 12 : 0)) -
                (dist2D(b.pos, looseTarget) + (b.stunTicks > 0 ? 12 : 0)));
            if (candidates[0])
                loosePrimaryChasers.add(candidates[0].id);
            if (candidates[1] && candidates[1].role !== 'GK' && candidates[1].stunTicks === 0 && dist2D(candidates[1].pos, looseTarget) < 7.5) {
                looseSupportChasers.add(candidates[1].id);
            }
        }
    }
    // 0.5 失误长传 / 传中 / 低速传球：防守方最近球员若更接近落点或距落点 < 12m，解除 shouldCBHold 提前前顶拦截
    const earlyPassInterceptors = new Map();
    const defendingTeam = ballTeam === 'home' ? 'away' : ballTeam === 'away' ? 'home' : null;
    if (ball.mode === 'pass' && !ball.skillProtectedPass && defendingTeam) {
        const passSpeed = Math.hypot(ball.vel.x, ball.vel.y);
        if (ball.passType === 'long' || ball.passType === 'cross' || passSpeed < 11) {
            const passPredPos = ball.passTargetPos && dist2D(ball.pos, ball.passTargetPos) <= 14
                ? { x: clamp(ball.passTargetPos.x, 2, PITCH.LENGTH - 2), y: clamp(ball.passTargetPos.y, 2, PITCH.WIDTH - 2) }
                : { x: clamp(ball.pos.x + ball.vel.x * 0.45, 2, PITCH.LENGTH - 2), y: clamp(ball.pos.y + ball.vel.y * 0.45, 2, PITCH.WIDTH - 2) };
            const intendedTarget = ball.targetPlayerId ? players.find(p => p.id === ball.targetPlayerId) : null;
            const nearestDef = players
                .filter(p => p.team === defendingTeam && !p.redCard && p.role !== 'GK' && p.stunTicks === 0)
                .sort((a, b) => dist2D(a.pos, passPredPos) - dist2D(b.pos, passPredPos))[0];
            if (nearestDef) {
                const defDist = dist2D(nearestDef.pos, passPredPos);
                const tgtDist = intendedTarget ? dist2D(intendedTarget.pos, passPredPos) : 99;
                const shouldInterceptEarly = (ball.passType === 'long' && (defDist <= tgtDist - 1.0 || (tgtDist > 8.5 && defDist < 11.0))) ||
                    (ball.passType === 'cross' && tgtDist > 7.5 && defDist < 12) ||
                    (passSpeed < 9.5 && tgtDist > 5.0 && (defDist <= tgtDist + 0.5 || defDist < 11));
                if (shouldInterceptEarly) {
                    earlyPassInterceptors.set(nearestDef.id, passPredPos);
                }
            }
        }
    }
    // 1. 为防守方挑选逼抢球员（含侦查弱点多人合围与切断出球线路）
    const pressers = new Set();
    let scoutCutLanePos = null;
    if (ball.mode !== 'loose') {
        if (defendingTeam) {
            const defDir = defendingTeam === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
            const defBallRelX = toRelativeX(ball.pos.x, defDir);
            const defStyle = defendingTeam === 'home' ? homeStyle : awayStyle;
            const defForm = defendingTeam === 'home' ? homeFormation : awayFormation;
            const defMods = defendingTeam === 'home' ? homeMods : awayMods;
            const defExploit = defMods?.scoutExploit;
            const defPot = clamp(defExploit?.potency ?? 1.0, 0.5, 1.5);
            const isMarkedHolder = !!holder &&
                !!defExploit &&
                (defExploit.targetPlayerIds.includes(holder.id) || defExploit.targetLines.includes(roleToLine(holder.role)));
            const preset = TACTICAL_PRESETS[defStyle];
            const pressDist = preset.pressDistance +
                clamp(defMods?.pressDistBonus ?? 0, 0, 8) +
                (isMarkedHolder ? 4.5 * defPot : 0);
            const defPlayers = players
                .filter(p => {
                if (p.team !== defendingTeam || p.redCard || p.role === 'GK')
                    return false;
                if (defStyle !== 'gegenpress' && defBallRelX < 46 && p.role === 'ST')
                    return false;
                return true;
            })
                .sort((a, b) => dist2D(a.pos, ball.pos) - dist2D(b.pos, ball.pos));
            // 判断是否为应该“退守延阻”的最后防线中卫（18~46m 内中卫优先退守卡位，不迎面扑空）
            const shouldCBHold = (p) => {
                if (p.role !== 'CB')
                    return false;
                if (defBallRelX >= 18)
                    return true;
                return false;
            };
            const primaryPresser = defPlayers.find(p => !shouldCBHold(p) && dist2D(p.pos, ball.pos) < pressDist + 10);
            if (primaryPresser) {
                pressers.add(primaryPresser.id);
            }
            else if (defPlayers[0] && defBallRelX < 18) {
                pressers.add(defPlayers[0].id);
            }
            const allowMultiPress = defBallRelX >= 48 || defStyle === 'gegenpress' || isMarkedHolder;
            const secondPresser = defPlayers.find(p => p.id !== primaryPresser?.id && !shouldCBHold(p));
            if (secondPresser &&
                allowMultiPress &&
                (preset.pressIntensity >= 1.1 || defMods?.extraPresser || isMarkedHolder) &&
                dist2D(secondPresser.pos, ball.pos) < pressDist + 3) {
                pressers.add(secondPresser.id);
                if (isMarkedHolder && holder) {
                    const attDir = holder.team === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
                    const outlet = players
                        .filter(m => m.team === holder.team && m.id !== holder.id && !m.redCard && m.role !== 'GK')
                        .sort((a, b) => toRelativeX(b.pos.x, attDir) - toRelativeX(a.pos.x, attDir))[0];
                    if (outlet) {
                        scoutCutLanePos = {
                            x: clamp(holder.pos.x * 0.62 + outlet.pos.x * 0.38, 2, PITCH.LENGTH - 2),
                            y: clamp(holder.pos.y * 0.62 + outlet.pos.y * 0.38, 2, PITCH.WIDTH - 2),
                        };
                    }
                }
            }
            const thirdPresser = defPlayers.find(p => !pressers.has(p.id) && p.role !== 'CB');
            if (thirdPresser && allowMultiPress && (defStyle === 'gegenpress' || defMods?.extraPresser || isMarkedHolder) && dist2D(thirdPresser.pos, ball.pos) < pressDist) {
                pressers.add(thirdPresser.id);
            }
        }
        else {
            for (const side of ['home', 'away']) {
                const nearest = players
                    .filter(p => p.team === side && !p.redCard && p.role !== 'GK')
                    .sort((a, b) => dist2D(a.pos, ball.pos) - dist2D(b.pos, ball.pos))[0];
                if (nearest)
                    pressers.add(nearest.id);
            }
        }
    }
    // 2. 统一计算每名无球球员目标坐标（无主球追抢 + 失误球拦截 + 接球追踪 + 锚点 + 越位线空间边界 + 行为倾斜）
    for (const p of players) {
        if (p.redCard || p.hasBall)
            continue;
        if (loosePrimaryChasers.has(p.id)) {
            p.targetPos = { x: looseTarget.x, y: looseTarget.y };
            continue;
        }
        if (looseSupportChasers.has(p.id)) {
            const dir = p.team === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
            const sideOffsetY = p.pos.y >= looseTarget.y ? 2.0 : -2.0;
            p.targetPos = {
                x: clamp(looseTarget.x - dir * 1.4, 2, PITCH.LENGTH - 2),
                y: clamp(looseTarget.y + sideOffsetY, 2, PITCH.WIDTH - 2),
            };
            continue;
        }
        const earlyPred = earlyPassInterceptors.get(p.id);
        if (earlyPred) {
            p.targetPos = { x: earlyPred.x, y: earlyPred.y };
            continue;
        }
        if (ball.mode === 'pass' && ball.targetPlayerId === p.id) {
            const passTeamMods = ball.lastTouchTeam === 'home' ? homeMods :
                ball.lastTouchTeam === 'away' ? awayMods : undefined;
            const usePassLanding = !!ball.passTargetPos &&
                (ball.skillProtectedPass || !!passTeamMods?.bypassOffside) &&
                dist2D(ball.pos, ball.passTargetPos) > 5.5;
            if (usePassLanding && ball.passTargetPos) {
                p.targetPos = {
                    x: clamp(ball.passTargetPos.x, 2, PITCH.LENGTH - 2),
                    y: clamp(ball.passTargetPos.y, 2, PITCH.WIDTH - 2),
                };
            }
            else {
                p.targetPos = {
                    x: clamp(ball.pos.x + ball.vel.x * 0.25, 2, PITCH.LENGTH - 2),
                    y: clamp(ball.pos.y + ball.vel.y * 0.25, 2, PITCH.WIDTH - 2),
                };
            }
            continue;
        }
        if (pressers.has(p.id)) {
            const dir = p.team === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
            // 仅最近的第一上抢者直扑持球人；若命中侦查弱点陷阱，第二上抢者切向出球线路，否则偏移 3.2m
            const presserArr = Array.from(pressers);
            const pIdx = presserArr.indexOf(p.id);
            if (pIdx === 1 && scoutCutLanePos) {
                p.targetPos = { x: scoutCutLanePos.x, y: scoutCutLanePos.y };
                continue;
            }
            const laneOffsetY = pIdx === 0 ? 0 : (p.pos.y >= ball.pos.y ? 3.2 : -3.2);
            const laneOffsetX = pIdx === 0 ? -dir * 0.6 : -dir * 2.4;
            p.targetPos = {
                x: clamp(ball.pos.x + laneOffsetX, 2, PITCH.LENGTH - 2),
                y: clamp(ball.pos.y + laneOffsetY, 2, PITCH.WIDTH - 2),
            };
            continue;
        }
        const dir = p.team === 'home' ? homeDir : (homeDir === 1 ? -1 : 1);
        const style = p.team === 'home' ? homeStyle : awayStyle;
        const formation = p.team === 'home' ? homeFormation : awayFormation;
        const teamMods = p.team === 'home' ? homeMods : awayMods;
        const slots = FORMATIONS[formation];
        const slot = slots[p.slotIndex] || slots[0];
        const hasPossession = ballTeam === null ? null : ballTeam === p.team;
        const rawAnchor = getDynamicAnchor(slot, ball.pos, dir, hasPossession, style, formation, teamMods, p.duty);
        const offsideX = getOffsideLineX(p.team, dir, players);
        const ballLimitX = holder ? holder.pos.x : ball.pos.x;
        const onsideMaxX = dir === 1
            ? Math.max(offsideX - 1.6, ballLimitX - 0.5)
            : Math.min(offsideX + 1.6, ballLimitX + 0.5);
        const clampOnside = (x) => p.role === 'GK' ? x : (dir === 1 ? Math.min(x, onsideMaxX) : Math.max(x, onsideMaxX));
        let tx = rawAnchor.x + (p.customOffset ? dir * p.customOffset.x : 0);
        let ty = rawAnchor.y + (p.customOffset ? p.customOffset.y : 0);
        // 无球防守退守延阻（Jockey/Contain）：当球进入己方44m内，非上抢后卫/后腰卡在持球人与球门之间边退边防
        if (hasPossession === false && (p.role === 'CB' || p.role === 'CDM' || p.role === 'LB' || p.role === 'RB' || p.role === 'LWB' || p.role === 'RWB')) {
            const ballRelX = toRelativeX(ball.pos.x, dir);
            const myRelX = toRelativeX(p.pos.x, dir);
            if (ballRelX < 44 && dist2D(p.pos, ball.pos) < 18) {
                const jockeyGap = style === 'park_bus' || style === 'counter' ? 4.2 : 3.4;
                const jockeyX = dir === 1 ? Math.max(6, ball.pos.x - jockeyGap) : Math.min(PITCH.LENGTH - 6, ball.pos.x + jockeyGap);
                if (myRelX > ballRelX - 4.5) {
                    const posBlend = clamp((p.attributes.positioning - 50) / 50, -0.15, 0.30);
                    const goalLineY = ball.pos.y * 0.75 + PITCH.GOAL_Y * 0.25;
                    tx = jockeyX;
                    ty = ty * (0.45 - posBlend * 0.25) + goalLineY * (0.55 + posBlend * 0.25);
                }
            }
        }
        // 持球进攻时：前场攻击手自然向高威胁空间前插；边前卫/中前卫/翼卫斜插禁区肋部接应
        if (hasPossession && holder) {
            const holderRelX = toRelativeX(holder.pos.x, dir);
            const isCounterStyle = style === 'park_bus' || style === 'counter' || getDefenseSystem(formation) === '5-back';
            const triggerRelX = isCounterStyle ? 24 : 46;
            const isSingleStrikerForm = formation === '5-4-1' || formation === '4-1-4-1' || formation === '4-4-1-1';
            const isThreeBack = getDefenseSystem(formation) === '3-back';
            const hasCDM = slots.some(s => s.role === 'CDM');
            const cmCount = slots.filter(s => s.role === 'CM').length;
            const isHoldingCM = p.role === 'CM' &&
                ((!hasCDM && cmCount >= 2 && p.slotIndex === slots.findIndex(s => s.role === 'CM')) ||
                    (formation === '4-1-2-1-2' && p.slotIndex === slots.findIndex(s => s.role === 'CM')));
            const isFB = p.role === 'LB' || p.role === 'RB';
            const sameFlankFB = isFB &&
                style !== 'park_bus' &&
                holderRelX > 54 &&
                ((p.role === 'LB' && holder.pos.y < PITCH.HALF_Y + 6) || (p.role === 'RB' && holder.pos.y > PITCH.HALF_Y - 6) || !!teamMods?.dualOverlap);
            const isAttRole = p.role === 'ST' || p.role === 'CAM' || p.role === 'LW' || p.role === 'RW' ||
                p.role === 'LM' || p.role === 'RM' ||
                sameFlankFB ||
                ((isCounterStyle || style === 'wing_play' || isThreeBack) && (p.role === 'LWB' || p.role === 'RWB')) ||
                (!isHoldingCM && (isSingleStrikerForm || style === 'balanced' || style === 'tiki_taka' || style === 'gegenpress' || isThreeBack || (teamMods?.boxCrashBonus ?? 0) > 0) && p.role === 'CM');
            if (isAttRole && holderRelX > triggerRelX) {
                const attPosShift = Math.round(clamp((p.attributes.positioning - 55) / 45, -0.15, 0.30) * 3.5);
                const diamondCmRestraint = formation === '4-1-2-1-2' && p.role === 'CM' ? 7 : 13;
                tx += dir * ((sameFlankFB ? 13 : isCounterStyle ? 12 : (p.role === 'CAM' || p.role === 'LW' || p.role === 'RW') ? (style === 'wing_play' && holderRelX > 60 ? 14 : 12) : (p.role === 'LM' || p.role === 'RM') ? 13 : p.role === 'CM' ? diamondCmRestraint : 8) + attPosShift);
                if (holderRelX > 64) {
                    // 进攻三区：持球侧边后卫沿边线套上，弱侧边锋/前腰/中前卫内收肋部与点球点接应倒三角/后点传中
                    if (sameFlankFB) {
                        ty = p.role === 'LB' ? Math.min(ty, 11) : Math.max(ty, PITCH.WIDTH - 11);
                    }
                    else {
                        const isWeakWing = (p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM') && Math.abs(holder.pos.y - p.pos.y) > 18;
                        const shrink = style === 'wing_play' && isWeakWing ? 0.24 : (isWeakWing || p.role === 'CAM' ? 0.30 : p.role === 'CM' ? 0.34 : 0.44);
                        if (isWeakWing && holderRelX > 64)
                            tx += dir * 3;
                        ty = style === 'wing_play' && (p.role === 'LW' || p.role === 'RW') && Math.abs(holder.pos.y - p.pos.y) < 16
                            ? ty
                            : PITCH.HALF_Y + (ty - PITCH.HALF_Y) * shrink;
                    }
                }
            }
        }
        // 侦查弱点行为偏移：防守时压缩对方中场核心传球通道；持球时向弱点边路倾斜并冲击对方防线身后
        if (hasPossession === false && teamMods?.scoutExploit?.targetLines.includes('MID') && (p.role === 'CM' || p.role === 'CDM' || p.role === 'CAM')) {
            const squeeze = 0.20 * clamp(teamMods.scoutExploit.potency ?? 1.0, 0.5, 1.5);
            ty = ty * (1 - squeeze) + ball.pos.y * squeeze;
        }
        if (hasPossession && holder && teamMods?.scoutExploit) {
            const ex = teamMods.scoutExploit;
            const pot = clamp(ex.potency ?? 1.0, 0.5, 1.5);
            const holderRelX = toRelativeX(holder.pos.x, dir);
            if (ex.targetFlank && holderRelX > 36 && ['CM', 'CAM', 'LW', 'RW', 'LM', 'RM', 'LB', 'RB'].includes(p.role)) {
                const flankY = ex.targetFlank === 'left' ? 12 : ex.targetFlank === 'right' ? PITCH.WIDTH - 12 : PITCH.HALF_Y;
                const flankPull = 0.22 * pot;
                ty = ty * (1 - flankPull) + flankY * flankPull;
            }
            if (ex.targetLines.includes('DEF') && holderRelX > 38 && (p.role === 'ST' || p.role === 'LW' || p.role === 'RW')) {
                tx += dir * (2.5 * pot);
            }
        }
        const isBypassRunner = !!hasPossession &&
            !!teamMods?.bypassOffside &&
            (p.role === 'ST' || p.role === 'LW' || p.role === 'RW' || p.role === 'CAM' || p.role === 'LM' || p.role === 'RM');
        if (isBypassRunner) {
            tx += dir * 5;
        }
        const rawTx = clamp(isBypassRunner ? tx : clampOnside(tx), 3, PITCH.LENGTH - 3);
        const rawTy = clamp(ty, 4, PITCH.WIDTH - 4);
        const moveDist = dist2D(p.targetPos, { x: rawTx, y: rawTy });
        // 防抖死区 (<0.8m 保持不动) + 指数平滑阻尼 (0.28)，消除球权切换时中后卫线拉风箱晃动
        if (moveDist >= 0.8) {
            const damp = isBypassRunner ? 0.75 : (moveDist > 18 ? 0.45 : 0.28);
            p.targetPos = {
                x: p.targetPos.x + (rawTx - p.targetPos.x) * damp,
                y: p.targetPos.y + (rawTy - p.targetPos.y) * damp,
            };
        }
    }
}
