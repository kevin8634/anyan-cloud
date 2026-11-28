// 11-28 Rhett 11-27 19:47：Lux3D 生成的资产在游戏内全部停用（不删文件）。本表 = assets_aholo/README.md 登记为 Lux3D 生成 / 由其派生的模型键（文件名去 .glb），
// 另有规则：LUX_* 前缀（写实职业 / 精英）、lib_* 前缀（离线武器库 assets_forgelib，取自 Lux3D 账户）。
// 11-28 22:05 Rhett：原先豁免的伊奥拉 dlc1_npc_iola、卡戎 dlc1_npc_charon、墨言 dlc1_npc_moyan（均为 Lux3D 05 线件）一并停用；
//   raw_iola3d（伊奥拉毛发卡片版，Rhett Blender 基于 05 线写实件）随伊奥拉一起停用。LUX3D_KEEP 留空（?on=lux3d 全部恢复）。
// 纯数据、不 import 任何东西：运行时 src/web/lux3d.ts 与构建 tools/asset-pack.mjs（正则读本文件）共用。
export const LUX3D_KEEP: string[] = [];
export const LUX3D_KEYS: string[] = [
  "dlc1_npc_iola", "dlc1_npc_charon", "dlc1_npc_moyan", "raw_iola3d",
  "LUX_Alchemy", "LUX_Alchemy40", "LUX_Alchemy_raw", "LUX_Chrono", "LUX_Chrono40", "LUX_Chrono_raw", "LUX_Coffin", "LUX_Coffin40", "LUX_Coffin_raw",
  "LUX_E_EchoForeman", "LUX_E_EchoPriest", "LUX_E_MirrorCaptain", "LUX_E_MirrorKnight", "LUX_E_SilentMonk", "LUX_Hunter", "LUX_Hunter40",
  "LUX_Hunter_raw", "LUX_Mage", "LUX_Mage40Robe", "LUX_Mage_raw", "LUX_Warrior", "LUX_Warrior40", "LUX_Warrior_raw", "ab_darksoul", "bash",
  "dlc1_bell_colossus", "dlc1_bell_sentinel", "dlc1_bellcrab", "dlc1_bronze_puppet", "dlc1_drowned", "dlc1_echo_foreman", "dlc1_echo_priest",
  "dlc1_lantern_moth", "dlc1_mirror_captain", "dlc1_mirror_knight", "dlc1_mirror_wraith", "dlc1_rope_wraith", "dlc1_silent_monk", "dlc1_siren",
  "dlc1_sleeper_a", "dlc1_sleeper_b", "dlc1_tide_whale", "dt_bandit", "dt_guard", "dt_jackal", "dt_kasra", "dt_mummy", "dt_priest", "dt_rashid",
  "dt_scarab", "dt_setekh", "dt_spawn", "dt_warden", "fc_berserk", "fc_bomber", "fc_guard", "fc_healer", "fc_prison", "fc_totem", "fd_bomber",
  "fd_golem", "fd_guard", "fd_healer", "fd_hound", "fd_master", "fd_mini", "fd_overseer", "fd_statue", "fd_totem", "fd_worker", "forge_anvil",
  "fr_ithran", "fr_keeper", "fr_knight", "fr_vesra", "fr_wyrm", "ic_bomber", "ic_guard", "ic_healer", "ic_heart", "ic_holger", "ic_totem", "ic_trolls",
  "ic_urga", "ic_wolf", "mt_berserk", "mt_bomber", "mt_guard", "mt_healer", "mt_offering", "mt_slag", "mt_totem", "raidA_bell_cage",
  "raidA_chapel_arch", "raidA_ferry_boat", "raidA_frozen_spire", "raidA_well_bell", "raid_gorak", "raid_priest", "raid_samur", "raid_twin",
  "raid_valkaz", "scene_bell", "scene_belltower", "scene_camp_anchor", "scene_camp_anvil", "scene_camp_barrel", "scene_camp_chain",
  "scene_camp_coalbasket", "scene_camp_crates", "scene_camp_figurehead", "scene_camp_firering", "scene_camp_lamppost", "scene_camp_noticeboard",
  "scene_camp_palisade", "scene_camp_rope", "scene_camp_stall", "scene_camp_tent", "scene_camp_weaponrack", "scene_camp_wreckwall", "scene_chain",
  "scene_gatebell", "scene_invertedtower", "scene_mirrorframe", "scene_reefspire", "scene_ruins", "scene_sea_bell", "scene_sea_chain",
  "scene_sea_kelp", "scene_sea_rock", "scene_shipwreck", "scene_wl_anchor", "scene_wl_bell_cage", "scene_wl_chain_hammer", "scene_wl_chapel_arch",
  "scene_wl_cracked_bell", "scene_wl_ferry_boat", "scene_wl_frozen_spire", "scene_wl_lantern", "scene_wl_well_bell", "w40_alchemy_dissolve",
  "w40_alchemy_swallow", "w40_chrono_owe", "w40_chrono_repay", "w40_coffin_sleepless", "w40_hunter_bow", "w40_hunter_bow_b", "w40_hunter_quiver",
  "w40_hunter_triad", "w40_mage_clash", "w40_warrior_ebb", "wd_archer", "wd_ashcult", "wd_ashpriest", "wd_beetle", "wd_boar", "wd_brute", "wd_cultist",
  "wd_elk", "wd_falling", "wd_firesprite", "wd_frostcult", "wd_iceelem", "wd_lavapup", "wd_metgolem", "wd_miner", "wd_mossgolem", "wd_redgolem",
  "wd_redmane", "wd_ruingolem", "wd_sandlord", "wd_skeleton", "wd_spider", "wd_starcult", "wd_starwolf", "wd_toad", "wd_treant", "wd_wolf", "wd_yurg",
  "weapon_bell_shield", "weapon_bell_staff", "weapon_bell_sword", "weapon_flask", "weapon_iron_coffin", "weapon_rock_axe", "weapon_rock_dagger",
  "weapon_rock_greataxe", "weapon_rock_greatsword", "weapon_rock_mace", "weapon_rock_orb", "weapon_rock_tome", "weapon_rock_wand",
  "weapon_soul_glaive", "weapon_time_chakram", "wl_ferry_death", "wl_ferry_death_apose", "wl_ferry_death_boss", "wl_ferry_death_fit",
  "wl_ferry_death_t", "wl_ferry_death_t_rigged", "wl_ferry_life", "wl_ferry_life_boss", "wl_gordon", "wl_gordon_boss", "wl_gordon_t_rig15k",
  "wl_gordon_t_rigged", "wl_morvis", "wl_morvis_boss", "wl_morvis_rigged", "wl_sarin", "wl_sarin_boss", "wl_sarin_t", "wl_sarin_t_Apose",
  "wl_sarin_t_rigged", "wl_virg", "wl_virg_boss", "wl_virg_t", "wl_virg_t_rigged"
];
