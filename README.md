# Auto Aim for Minecraft Bedrock

Arrows curve toward nearby targets in flight. Aim a little to the side of a mob and watch the arrow bend toward it. The arrow still has to hit its target to deal damage.

<!-- ![An arrow curving toward a mob after a slightly off-center shot](docs/auto-aim.gif) -->

## Installation

1. Download the `.mcaddon` file from [GitHub Releases](https://github.com/BizCub/auto-aim-bedrock/releases).
2. Open the file with Minecraft and wait for both packs to import.
3. In your world settings, activate **Auto Aim** under **Behavior Packs**. The linked resource pack provides the menu translations.

The add-on targets Minecraft Bedrock 1.21.100 and later. It uses stable scripting APIs. No experimental features or cheats are required.

## Settings

Enter `/autoaim` in chat, adjust the settings, then select **Save settings**. The menu is available in English and Russian.

| Setting | Who can change it | Default | Effect |
| --- | --- | --- | --- |
| Allow arrows to target me | Each player | On | Allows incoming arrows to steer toward you. |
| Target acquisition range | World operators | 6 blocks | How close an arrow must get to a target before it can start turning. Adjustable from 1 to 32 blocks. |
| Maximum deviation | World operators | 2 blocks | How far a target can be from the arrow’s projected path when guidance starts. Adjustable from 1 to 16 blocks. |

## Multiplayer

Turning off **Allow arrows to target me** keeps your own aim assist active. Other players and skeletons can still hit you with a direct shot. With PvP disabled, arrows fired by players ignore other players when choosing a target.

Arrows skip their shooter and players in Creative or Spectator mode. A solid wall between an arrow and a target blocks acquisition.
