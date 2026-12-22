import { FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { type Vector3, CommandPermissionLevel, CustomCommandStatus, Entity, GameMode, Player, system, world } from "@minecraft/server";

const settings = {
    range: { key: "bizcub:autoaim_range", initial: 6, max: 32 },
    deviation: { key: "bizcub:autoaim_deviation", initial: 2, max: 16 }
};

function readSetting(option: keyof typeof settings) {
    const { key, initial, max } = settings[option];
    const value = world.getDynamicProperty(key);
    return typeof value === "number" && value > 0 && value <= max ? value : initial;
}
const exclusionTag = "bizcub.snaip";
type Lock = { target: Entity; origin: Vector3; direction: Vector3 };
const arrows = new Map<Entity, Lock | undefined>();

function message(key: string) {
    return { translate: `auto_aiming.menu.${key}` };
}

async function openMenu(player: Player, retries = 5): Promise<void> {
    if (!player.isValid) return;
    const operator = player.commandPermissionLevel >= CommandPermissionLevel.GameDirectors;
    const options = ["range", "deviation"] as const;
    const current = options.map(option => Math.max(1, Math.round(readSetting(option))));
    const form = new ModalFormData()
        .title(message("title"))
        .header(message("personal"))
        .toggle(message("targetable"), { defaultValue: !player.hasTag(exclusionTag) });
    if (operator) {
        form.header(message("world"));
        options.forEach((option, index) => {
            form.slider(message(option), 1, settings[option].max, {
                defaultValue: current[index],
                valueStep: 1
            });
        });
    }
    form.submitButton(message("save"));
    try {
        const result = await form.show(player);
        if (!player.isValid) return;
        if (result.cancelationReason === FormCancelationReason.UserBusy) {
            if (retries > 0) system.runTimeout(() => openMenu(player, retries - 1), 2);
            else player.sendMessage(message("error"));
            return;
        }
        if (result.canceled || !result.formValues) return;
        const [targetable, ...values] = result.formValues.filter(value => value != null);
        if (typeof targetable !== "boolean") return;
        if (targetable) player.removeTag(exclusionTag);
        else player.addTag(exclusionTag);
        if (!operator || player.commandPermissionLevel < CommandPermissionLevel.GameDirectors) return;
        options.forEach((option, index) => {
            const { key, max } = settings[option];
            const value = values[index];
            if (typeof value !== "number" || !Number.isInteger(value)) return;
            if (value >= 1 && value <= max && value !== current[index]) {
                world.setDynamicProperty(key, value);
            }
        });
    } catch (error) {
        console.warn(String(error));
        if (player.isValid) player.sendMessage(message("error"));
    }
}

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerCommand({
        name: "bizcub:autoaim",
        description: "commands.auto_aiming.description",
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false
    }, ({ sourceEntity: player }) => {
        if (!(player instanceof Player)) return { status: CustomCommandStatus.Failure };
        system.run(() => openMenu(player));
        return { status: CustomCommandStatus.Success };
    });
});

world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity.typeId === "minecraft:arrow") arrows.set(entity, undefined);
});

function subtract(a: Vector3, b: Vector3) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(v: Vector3, factor: number) {
    return { x: v.x * factor, y: v.y * factor, z: v.z * factor };
}

function dot(a: Vector3, b: Vector3) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

function length(v: Vector3) {
    return Math.hypot(v.x, v.y, v.z);
}

function findTarget(arrow: Entity, owner: Player, direction: Vector3, targetRange: number, maxDeviation: number, lock?: Lock) {
    const location = arrow.location;
    const candidates = lock ? [lock.target] : arrow.dimension.getEntities({
        location,
        maxDistance: targetRange + 2,
        excludeTags: [exclusionTag],
        excludeTypes: ["minecraft:arrow", "minecraft:item", "minecraft:xp_orb", "minecraft:armor_stand"]
    });
    let best: { target: Entity; aim: Vector3; distance: number } | undefined;
    for (const target of candidates) {
        if (!target.isValid || target.id === owner.id || target.hasTag(exclusionTag)) continue;
        if (target.dimension.id !== arrow.dimension.id || (target.getComponent("minecraft:health")?.currentValue ?? 0) <= 0) continue;
        if (target instanceof Player) {
            const mode = target.getGameMode();
            if (mode === GameMode.Creative || mode === GameMode.Spectator) continue;
            if (!world.gameRules.pvp) continue;
        }
        const point = target.location;
        point.y += (target.getHeadLocation().y - point.y) * 0.65;
        const offset = subtract(point, location);
        const distance = length(offset);
        if (distance > targetRange || distance < 0.01 || (best && distance >= best.distance)) continue;
        const aim = scale(offset, 1 / distance);
        if (dot(direction, aim) <= 0) continue;
        const axis = lock?.direction ?? direction;
        const relative = lock ? subtract(point, lock.origin) : offset;
        if (dot(axis, aim) <= 0 || length(subtract(relative, scale(axis, dot(relative, axis)))) > maxDeviation) continue;
        if (arrow.dimension.getBlockFromRay(location, aim, { maxDistance: distance })) continue;
        best = { target, aim, distance };
    }
    return best;
}

system.runInterval(() => {
    if (!arrows.size) return;
    const targetRange = readSetting("range");
    const maxDeviation = readSetting("deviation");
    for (const [arrow, lock] of arrows) {
        if (!arrow.isValid || arrow.isOnGround) {
            arrows.delete(arrow);
            continue;
        }
        const owner = arrow.getComponent("minecraft:projectile")?.owner;
        if (!(owner instanceof Player) || !owner.isValid) {
            arrows.delete(arrow);
            continue;
        }
        const velocity = arrow.getVelocity();
        const speed = length(velocity);
        if (speed < 0.01) {
            arrows.delete(arrow);
            continue;
        }
        const direction = scale(velocity, 1 / speed);
        const hit = findTarget(arrow, owner, direction, targetRange, maxDeviation, lock);
        if (!hit) {
            if (lock) arrows.delete(arrow);
            continue;
        }
        if (!lock) arrows.set(arrow, { target: hit.target, origin: arrow.location, direction });
        const angle = Math.acos(Math.min(1, dot(direction, hit.aim)));
        if (angle < 0.001) continue;
        const turn = Math.min(Math.PI / 4, angle * (hit.distance <= speed * 1.25 ? 1 : 0.65));
        const lateral = subtract(hit.aim, scale(direction, Math.cos(angle)));
        const next = subtract(scale(direction, Math.cos(turn)), scale(lateral, -Math.sin(turn) / Math.sin(angle)));
        arrow.applyImpulse(subtract(scale(next, speed), velocity));
    }
}, 1);
