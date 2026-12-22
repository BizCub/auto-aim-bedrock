import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, Entity, GameMode, Player, system, world } from "@minecraft/server";

const exclusionTag = "bizcub.snaip";
const arrows = new Map<Entity, number>();

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    const setting = "bizcub:autoaim_setting";
    const state = "bizcub:autoaim_state";
    customCommandRegistry.registerEnum(setting, ["targetable"]);
    customCommandRegistry.registerEnum(state, ["on", "off"]);
    customCommandRegistry.registerCommand({
        name: "bizcub:autoaim",
        description: "commands.auto_aiming.description",
        mandatoryParameters: [
            { name: setting, type: CustomCommandParamType.Enum },
            { name: state, type: CustomCommandParamType.Enum }
        ],
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false
    }, ({ sourceEntity: player }, option, value) => {
        if (!(player instanceof Player)) return { status: CustomCommandStatus.Failure };
        system.run(() => {
            if (!player.isValid) return;
            if (value === "off") player.addTag(exclusionTag);
            else player.removeTag(exclusionTag);
            player.sendMessage({ translate: `commands.auto_aiming.${option}.${value}.success` });
        });
        return { status: CustomCommandStatus.Success };
    });
});

world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity.typeId === "minecraft:arrow") arrows.set(entity, system.currentTick);
});

function findTarget(arrow: Entity, owner: Entity | undefined) {
    const location = arrow.location;
    const candidates = arrow.dimension.getEntities({
        location,
        maxDistance: 2,
        excludeTags: [exclusionTag],
        excludeTypes: ["minecraft:arrow", "minecraft:item", "minecraft:xp_orb", "minecraft:armor_stand"]
    });
    let nearest: Entity | undefined;
    let best = Infinity;
    for (const target of candidates) {
        if (target.id === owner?.id || (target.getComponent("minecraft:health")?.currentValue ?? 0) <= 0) continue;
        if (target instanceof Player) {
            const mode = target.getGameMode();
            if (mode === GameMode.Creative || mode === GameMode.Spectator) continue;
            if (owner instanceof Player && !world.gameRules.pvp) continue;
        }
        const { x, y, z } = target.location;
        const distance = (x - location.x) ** 2 + (y - location.y) ** 2 + (z - location.z) ** 2;
        if (distance < best) {
            best = distance;
            nearest = target;
        }
    }
    return nearest;
}

system.runInterval(() => {
    for (const [arrow, spawned] of arrows) {
        if (!arrow.isValid || arrow.isOnGround) {
            arrows.delete(arrow);
            continue;
        }
        const age = system.currentTick - spawned + 1;
        if (age < 4) continue;
        const { x, y, z } = arrow.getVelocity();
        if (x === 0 && y === 0 && z === 0) {
            arrows.delete(arrow);
            continue;
        }
        const owner = arrow.getComponent("minecraft:projectile")?.owner;
        const target = findTarget(arrow, owner);
        if (!target) continue;
        arrows.delete(arrow);
        target.applyDamage(4.5, { damagingProjectile: arrow, damagingEntity: owner });
        if (arrow.isValid) arrow.remove();
    }
}, 1);
