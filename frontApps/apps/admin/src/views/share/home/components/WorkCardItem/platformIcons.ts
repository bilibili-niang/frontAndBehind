/**
 * 网盘平台 → icon 资产映射（2026-10-24 作品卡 hover 平台 icon 组）。
 * icon 来源：各网盘官网 favicon（ALIYUN/QUARK/BAIDU/PAN_115/PAN_123/TIANYI/LANZOU）；
 * MAGNET/OTHER 与未收录平台回退通用云朵线性图标（cloud-other.svg，白色描边适配深色海报遮罩）。
 * 移动云盘(CMCC)/OneDrive/Google 官网资产抓取失败且库内暂无量，暂走通用回退。
 */
import aliyunIcon from "@/assets/platforms/aliyun.ico";
import baiduIcon from "@/assets/platforms/baidu.ico";
import cloudOtherIcon from "@/assets/platforms/cloud-other.svg";
import lanzouIcon from "@/assets/platforms/lanzou.ico";
import magnetIcon from "@/assets/platforms/magnet.svg";
import pan115Icon from "@/assets/platforms/pan115.ico";
import pan123Icon from "@/assets/platforms/pan123.ico";
import quarkIcon from "@/assets/platforms/quark.ico";
import tianyiIcon from "@/assets/platforms/tianyi.png";

export const PLATFORM_ICONS: Record<string, string> = {
  ALIYUN: aliyunIcon,
  QUARK: quarkIcon,
  BAIDU: baiduIcon,
  PAN_115: pan115Icon,
  PAN_123: pan123Icon,
  TIANYI: tianyiIcon,
  LANZOU: lanzouIcon,
  MAGNET: magnetIcon,
};

export const FALLBACK_PLATFORM_ICON = cloudOtherIcon;
