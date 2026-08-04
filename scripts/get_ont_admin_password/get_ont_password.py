#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
光猫超级管理员（CMCCAdmin）密码获取工具
适用：中国移动（CMCC）系列光猫（中兴 ZXHN F650/F660/F673A 等）
前提：可查看光猫背面标签上的 USER 用户名和密码（拥有物理控制权）
"""

import argparse
import getpass
import os
import re
import sys
import time
import warnings
# telnetlib 在 3.11+ 标记弃用，但目前仍是跨平台 telnet 的标准库唯一选择
with warnings.catch_warnings():
    warnings.simplefilter("ignore", category=DeprecationWarning)
    import telnetlib
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from typing import Optional, Tuple, List, Dict


# ==================== 工具函数 ====================

def _print_banner() -> None:
    banner = r"""
  ______   __    __  ________   ______   __    __  ________ 
 /      \ /  \  /  |/        | /      \ /  \  /  |/        |
/$$$$$$  |$$  \ $$ |$$$$$$$$/ /$$$$$$  |$$  \ $$ |$$$$$$$$/ 
$$ \__$$/ $$$  \$$ |$$ |__    $$ |  $$/ $$$  \$$ |$$ |__    
$$      \ $$$$  $$ |$$    |   $$ |      $$$$  $$ |$$    |   
 $$$$$$  |$$ $$ $$ |$$$$$/    $$ |   __ $$ $$ $$ |$$$$$/    
/  \__$$ |$$ |$$$$ |$$ |      $$ \__/  |$$ |$$$$ |$$ |      
$$    $$/ $$ | $$$ |$$ |      $$    $$/ $$ | $$$ |$$ |      
 $$$$$$/  $$/   $$/ $$/        $$$$$$/  $$/   $$/ $$/       

            光猫超级管理员密码获取工具
    ========================================
    【合法使用声明】
    本工具仅用于管理您拥有所有权的网络设备。
    任何未经授权访问他人设备的行为均属违法。
    """
    print(banner)


def _log(msg: str, level: str = "INFO") -> None:
    levels = {"INFO": "[*]", "OK": "[+]", "WARN": "[!]", "ERR": "[-]", "INPUT": "[?]"}
    prefix = levels.get(level, "[*]")
    color_map = {
        "INFO": "\033[94m", "OK": "\033[92m",
        "WARN": "\033[93m", "ERR": "\033[91m",
        "INPUT": "\033[95m"
    }
    reset = "\033[0m"
    color = color_map.get(level, "")
    print(f"{color}{prefix}{reset} {msg}")


def _print_separator(title: str = "") -> None:
    width = 60
    if title:
        pad = (width - len(title) - 2) // 2
        line = "=" * max(pad, 2)
        print(f"\n{line} {title} {line}")
    else:
        print("\n" + "=" * width)


# ==================== 阶段 1: 自动开启 Telnet ====================

def try_enable_telnet(host: str, timeout: int = 10) -> bool:
    """
    尝试通过 HTTP 访问开启 Telnet 的隐藏页面
    注意：由于该页面通常需要浏览器手动点击，这里仅做连通性探测并给出指引
    """
    _log(f"正在检测光猫 Web 管理页面是否可达: http://{host}", "INFO")

    urls_to_try = [
        f"http://{host}/",
        f"http://{host}/webcmcc/telnet.html",
        f"http://{host}/start.ghtml",
    ]

    reachable = False
    for url in urls_to_try:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            resp = urllib.request.urlopen(req, timeout=timeout)
            status = resp.getcode()
            if status == 200:
                reachable = True
                content = resp.read(512).decode("utf-8", errors="ignore")
                title_match = re.search(r"<title>(.*?)</title>", content, re.I)
                title = title_match.group(1).strip() if title_match else "(无标题)"
                _log(f"页面可达: {url}  [{title}]", "OK")
        except Exception as e:
            _log(f"无法访问 {url}: {type(e).__name__}", "WARN")

    if not reachable:
        _log(f"无法连接到光猫 Web 管理界面，请检查：", "ERR")
        _log(f"  1. 电脑是否连接到光猫 LAN/WiFi", "ERR")
        _log(f"  2. 光猫 IP 是否正确（当前: {host}）", "ERR")
        _log(f"  3. 是否可以在浏览器中打开 http://{host}", "ERR")
        return False

    _print_separator("Telnet 开启指引")
    _log("请在浏览器中执行以下操作手动开启 Telnet：", "WARN")
    _log(f"  1. 打开: http://{host}/webcmcc/telnet.html", "INFO")
    _log(f"  2. 点击『开启 Telnet』按钮", "INFO")
    _log(f"  3. 如果上述 404，可尝试: http://{host}/start.ghtml 登录后查找 Telnet 开关", "INFO")
    _log("", "INFO")
    _log("开启 Telnet 后，按回车键继续...", "INPUT")
    try:
        input()
    except (EOFError, KeyboardInterrupt):
        pass
    return True


# ==================== 阶段 2: Telnet 连接与登录 ====================

class OntTelnetClient:
    """光猫 Telnet 客户端封装"""

    def __init__(self, host: str, port: int = 23, timeout: int = 15):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.tn: Optional[telnetlib.Telnet] = None
        self._encoding = "ascii"

    def connect(self) -> None:
        _log(f"正在连接 Telnet {self.host}:{self.port} ...", "INFO")
        self.tn = telnetlib.Telnet(self.host, self.port, timeout=self.timeout)
        _log("Telnet 连接成功", "OK")

    def close(self) -> None:
        if self.tn:
            try:
                self.tn.close()
            except Exception:
                pass
            self.tn = None

    def _read_until_prompt(self, timeout: Optional[int] = None,
                           prompts: Tuple[str, ...] = ("login:", "Password:", "$", "#", ">")) -> str:
        """读取输出直到出现指定提示符"""
        timeout = timeout or self.timeout
        encoded_prompts = [p.encode(self._encoding, errors="ignore") for p in prompts]
        try:
            idx, _, data = self.tn.expect(encoded_prompts, timeout=timeout)
            output = data.decode(self._encoding, errors="ignore")
            if idx >= 0:
                output += prompts[idx]
            return output
        except Exception as e:
            _log(f"读取 Telnet 输出失败: {e}", "WARN")
            return ""

    def _send_line(self, line: str) -> None:
        """发送一行命令（自动加 \n）"""
        if not self.tn:
            raise RuntimeError("Telnet 未连接")
        data = (line + "\n").encode(self._encoding, errors="ignore")
        self.tn.write(data)

    def login(self, username: str, password: str) -> bool:
        """执行 Telnet 登录"""
        _log("等待登录提示符 ...", "INFO")
        output = self._read_until_prompt(timeout=10, prompts=("login:", "Login:", "username:", "Username:"))

        if not output or ("login:" not in output.lower() and "username:" not in output.lower()):
            # 有些设备连接后直接给 shell，或先出现 Password
            if "$" in output or "#" in output or ">" in output:
                _log("已处于登录 shell，无需再次登录", "OK")
                return True
            _log(f"未检测到登录提示符，当前输出尾部: {repr(output[-100:])}", "WARN")
            # 仍尝试发送用户名
            _log(f"尝试发送用户名: {username}", "INFO")

        _log(f"发送用户名: {username}", "INFO")
        self._send_line(username)

        _log("等待密码提示符 ...", "INFO")
        output = self._read_until_prompt(timeout=10, prompts=("password:", "Password:"))

        if "password:" not in output.lower():
            _log(f"未检测到密码提示符，当前尾部: {repr(output[-100:])}", "WARN")

        _log("发送密码: ******", "INFO")
        self._send_line(password)

        # 等待 shell 提示符
        _log("等待 shell 提示符 ...", "INFO")
        output = self._read_until_prompt(timeout=15, prompts=("$", "#", ">", "Login incorrect", "Authentication failed"))

        # 检查是否登录失败
        if "incorrect" in output.lower() or "failed" in output.lower() or "invalid" in output.lower():
            _log("登录失败！用户名或密码错误", "ERR")
            return False

        if "$" in output or "#" in output or ">" in output:
            _log("登录成功，已进入 shell", "OK")
            # 尝试判断编码（有些光猫用 GBK/GB2312）
            self._detect_encoding(output)
            return True

        _log(f"不确定登录状态，当前输出: {repr(output[-200:])}", "WARN")
        return "$" in output or "#" in output or ">" in output

    def _detect_encoding(self, sample: str) -> None:
        """简单探测输出编码"""
        # 如果有乱码，尝试切换到 GBK
        if "\ufffd" in sample:
            self._encoding = "gbk"
            _log("检测到乱码，切换为 GBK 编码", "WARN")

    def exec_cmd(self, cmd: str, timeout: int = 10,
                 expect_prompts: Tuple[str, ...] = ("$", "#", ">")) -> str:
        """执行一条 shell 命令并返回输出"""
        self._send_line(cmd)
        output = self._read_until_prompt(timeout=timeout, prompts=expect_prompts)

        # 去除命令回显和末尾提示符
        lines = output.splitlines()
        # 跳过第一行（命令本身的回显）
        result_lines = lines[1:] if lines else []
        # 移除最后的提示符行
        if result_lines and any(p in result_lines[-1] for p in expect_prompts):
            result_lines = result_lines[:-1]

        return "\n".join(result_lines).strip()

    def exec_cmd_raw(self, cmd: str, timeout: int = 10,
                     expect_prompts: Tuple[str, ...] = ("$", "#", ">")) -> str:
        """执行命令，返回完整原始输出"""
        self._send_line(cmd)
        return self._read_until_prompt(timeout=timeout, prompts=expect_prompts)


# ==================== 阶段 3: 获取 XML 配置文件 ====================

def fetch_backup_xml(client: OntTelnetClient, workdir: str = "/config/workb") -> Optional[str]:
    """
    在光猫上查找并读取 backup_lastgood.xml
    返回 XML 内容字符串
    """
    _print_separator("读取配置文件")
    _log(f"进入目录: {workdir}", "INFO")

    # cd 到目录
    out = client.exec_cmd(f"cd {workdir}")
    _log(f"cd 输出: {out[:100] if out else '(空)'}", "INFO")

    # ls 查看文件
    _log("执行 ls 列目录 ...", "INFO")
    ls_out = client.exec_cmd("ls")
    if ls_out:
        _log(f"目录内容:\n{ls_out}", "INFO")
    else:
        # 部分光猫需要用 ls -l 或 dir
        ls_out = client.exec_cmd("ls -la")
        _log(f"ls -la 输出:\n{ls_out[:800] if ls_out else '(空)'}", "INFO")

    # 确定目标文件名
    target_file = None
    if "backup_lastgood.xml" in ls_out:
        target_file = "backup_lastgood.xml"
    elif "backup" in ls_out.lower() and ".xml" in ls_out.lower():
        # 尝试匹配其他 backup XML
        for line in ls_out.splitlines():
            if "backup" in line.lower() and ".xml" in line.lower():
                match = re.search(r"(backup\S*\.xml)", line, re.I)
                if match:
                    target_file = match.group(1)
                    _log(f"找到替代备份文件: {target_file}", "WARN")
                    break

    if not target_file:
        # 尝试额外查找
        _log("未在 ls 中直接找到，尝试 find 搜索 ...", "WARN")
        find_out = client.exec_cmd("find /config -name '*.xml' 2>/dev/null | head -20", timeout=20)
        if find_out:
            _log(f"找到的 XML 文件:\n{find_out}", "INFO")
            for line in find_out.splitlines():
                line = line.strip()
                if "backup" in line.lower() or "workb" in line.lower() or "lastgood" in line.lower():
                    target_file = line
                    _log(f"选中目标文件: {target_file}", "WARN")
                    break

    if not target_file:
        _log("未找到 backup XML 配置文件", "ERR")
        return None

    _log(f"读取文件内容: {target_file}", "INFO")

    # 尝试多种方式读取
    xml_content = None
    for read_cmd in [
        f"cat {target_file}",
        f"cat ./{target_file}" if not target_file.startswith("/") else None,
    ]:
        if not read_cmd:
            continue
        out = client.exec_cmd(read_cmd, timeout=30)
        if out and ("<?xml" in out or "<Value" in out or "CMCCAdmin" in out):
            xml_content = out
            _log(f"通过 {read_cmd.split()[0]} 成功读取 ({len(xml_content)} 字符)", "OK")
            break

    if not xml_content:
        # 如果 cat 结果很短或没有内容，尝试分块读取或直接 grep
        _log("直接 cat 失败，尝试 grep 提取关键字段 ...", "WARN")
        return _extract_via_grep(client, target_file)

    return xml_content


def _extract_via_grep(client: OntTelnetClient, filepath: str) -> Optional[str]:
    """当 XML 无法完整读取时，用 grep 单独提取关键字段"""
    _log("使用 grep 模式提取关键信息", "WARN")
    results: Dict[str, str] = {}

    grep_cmd_account = f'grep -i -n "aucTeleAccountName" {filepath}'
    grep_cmd_password = f'grep -i -n "aucTeleAccountPassword" {filepath}'
    grep_admin_name = f'grep -i -n "CMCCAdmin" {filepath}'
    grep_admin_pass = (
        'grep -i -n "admin" ' + filepath
        + ' | grep -i -E "name=|password=|value="'
    )

    for label, cmd in [
        ("超级用户名 (aucTeleAccountName)", grep_cmd_account),
        ("超级密码 (aucTeleAccountPassword)", grep_cmd_password),
        ("CMCCAdmin 关键字", grep_admin_name),
        ("admin 相关行", grep_admin_pass),
    ]:
        try:
            out = client.exec_cmd(cmd, timeout=15)
            if out:
                results[label] = out
                _log(f"{label}:", "OK")
                for line in out.splitlines():
                    _log(f"    {line}", "INFO")
            else:
                _log(f"{label}: 无匹配", "WARN")
        except Exception as e:
            _log(f"{label}: 执行失败 {e}", "ERR")

    # 合成一个最小 XML 以便复用下游解析逻辑
    if results:
        combined = "\n".join(v for v in results.values() if v)
        return f"<synthetic>\n{combined}\n</synthetic>"
    return None


# ==================== 阶段 4: 解析 XML 提取账号密码 ====================

def parse_accounts_from_xml(xml_content: str) -> List[Dict[str, str]]:
    """
    解析 XML 内容，提取所有账号/密码对
    重点匹配：<Value Name="aucTeleAccountName" Value="CMCCAdmin"/>
              <Value Name="aucTeleAccountPassword" Value="XXX"/>
    """
    accounts: List[Dict[str, str]] = []

    # ---- 策略 1: 逐行正则解析（最可靠，不依赖合法 XML 结构） ----
    name_pattern = re.compile(
        r'Name\s*=\s*"([^"]+)"\s+Value\s*=\s*"([^"]*)"',
        re.IGNORECASE
    )
    # 兼容 Value 在后 Name 在前
    name_pattern2 = re.compile(
        r'Value\s*=\s*"([^"]*)"\s+Name\s*=\s*"([^"]+)"',
        re.IGNORECASE
    )
    # 兼容单引号
    name_pattern3 = re.compile(
        r"Name\s*=\s*'([^']+)'\s+Value\s*=\s*'([^']*)'",
        re.IGNORECASE
    )

    kv_pairs: List[Tuple[str, str]] = []
    for line in xml_content.splitlines():
        for m in name_pattern.finditer(line):
            kv_pairs.append((m.group(1), m.group(2)))
        for m in name_pattern2.finditer(line):
            kv_pairs.append((m.group(2), m.group(1)))
        for m in name_pattern3.finditer(line):
            kv_pairs.append((m.group(1), m.group(2)))

    # 按顺序配对 accountName <-> accountPassword
    account_map: Dict[str, str] = {}
    password_map: Dict[str, str] = {}
    user_order: List[str] = []

    for name, value in kv_pairs:
        name_lower = name.lower()
        if "teleaccountname" in name_lower or "accountname" in name_lower:
            idx = "0"
            # 尝试提取编号如 aucTeleAccountName1 / _2
            num_match = re.search(r"(\d+)$", name)
            if num_match:
                idx = num_match.group(1)
            if idx not in account_map:
                user_order.append(idx)
            account_map[idx] = value
        elif "teleaccountpassword" in name_lower or "accountpassword" in name_lower:
            idx = "0"
            num_match = re.search(r"(\d+)$", name)
            if num_match:
                idx = num_match.group(1)
            password_map[idx] = value

    # 组装账户
    all_indices = set(list(account_map.keys()) + list(password_map.keys()))
    for idx in sorted(all_indices, key=lambda x: (x.isdigit(), int(x) if x.isdigit() else x)):
        acc = account_map.get(idx, "")
        pwd = password_map.get(idx, "")
        if acc or pwd:
            accounts.append({
                "index": idx,
                "username": acc,
                "password": pwd,
                "is_super": "CMCCAdmin" in acc or "tele" in (acc + pwd).lower()
            })

    # ---- 策略 2: 整体 grep admin / password 作为额外线索 ----
    extra_lines: List[str] = []
    for line in xml_content.splitlines():
        low = line.lower()
        if ("admin" in low and ("name=" in low or "password=" in low or "value=" in low)) \
           or ("cmccadmin" in low):
            extra_lines.append(line.strip())

    if not accounts and not extra_lines:
        # 策略 3: XML 合法时用 ET 解析
        try:
            # 尝试提取最大的一段合法 XML
            xml_match = re.search(r"<\?xml[\s\S]*", xml_content)
            if xml_match:
                subset = xml_match.group(0)
                # 截断到最后一个闭合标签
                end = subset.rfind(">") + 1
                if end > 100:
                    subset = subset[:end]
                    root = ET.fromstring(subset)
                    for elem in root.iter("Value"):
                        n = elem.attrib.get("Name", "")
                        v = elem.attrib.get("Value", "")
                        if "admin" in (n + v).lower() or "password" in n.lower() or "accountname" in n.lower():
                            extra_lines.append(f'<Value Name="{n}" Value="{v}"/>')
        except ET.ParseError as e:
            _log(f"XML 解析器失败（XML 可能有结构问题，已用正则替代）: {e}", "WARN")

    return accounts


def print_results(accounts: List[Dict[str, str]], raw_xml: Optional[str]) -> None:
    """格式化打印解析结果"""
    _print_separator("解析结果")

    if accounts:
        _log(f"共找到 {len(accounts)} 个账号：", "OK")
        for i, acc in enumerate(accounts, 1):
            tag = " ⭐ 超级管理员" if acc.get("is_super") else ""
            _log(f"账号 #{i}{tag}:", "OK")
            _log(f"    编号索引: {acc.get('index', '-')}", "INFO")
            _log(f"    用户名  : {acc.get('username') or '(空)'}", "INFO")
            _log(f"    密  码  : {acc.get('password') or '(空)'}", "INFO")

        # 高亮超级管理员
        supers = [a for a in accounts if a.get("is_super") or "CMCCAdmin" in a.get("username", "")]
        if supers:
            _print_separator("⭐ 超级管理员（CMCCAdmin） ⭐")
            for s in supers:
                _log(f"登录地址  : http://192.168.1.1", "OK")
                _log(f"用户名    : {s.get('username')}", "OK")
                _log(f"密  码    : {s.get('password')}", "OK")
            _print_separator()
    else:
        _log("未从 XML 中解析出结构化账号。以下是 grep 模式下的原始匹配行：", "WARN")

    # 额外输出 raw 线索
    if raw_xml:
        _log("", "INFO")
        _log("--- 原始线索（含 admin/password 关键字的行） ---", "INFO")
        shown = 0
        for line in raw_xml.splitlines():
            low = line.lower()
            if ("admin" in low and ("value=" in low or "name=" in low)) \
               or "password" in low or "accountname" in low or "cmccadmin" in low:
                clean = line.strip()
                if clean:
                    _log(f"  {clean}", "INFO")
                    shown += 1
                    if shown >= 50:
                        _log("  ... (已截断，完整内容请查看 output 目录)", "WARN")
                        break


# ==================== 主流程 ====================

def save_outputs(host: str, xml_content: Optional[str],
                 accounts: List[Dict[str, str]]) -> str:
    """保存 XML 和解析结果到 outputs 目录"""
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "outputs")
    os.makedirs(out_dir, exist_ok=True)
    ts = time.strftime("%Y%m%d_%H%M%S")

    saved_files: List[str] = []

    if xml_content:
        xml_path = os.path.join(out_dir, f"ont_{host.replace('.', '_')}_{ts}.xml")
        with open(xml_path, "w", encoding="utf-8") as f:
            f.write(xml_content)
        saved_files.append(xml_path)

    if accounts:
        result_path = os.path.join(out_dir, f"ont_{host.replace('.', '_')}_{ts}_result.txt")
        with open(result_path, "w", encoding="utf-8") as f:
            f.write(f"光猫 IP: {host}\n")
            f.write(f"导出时间: {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
            f.write("=" * 50 + "\n")
            for i, acc in enumerate(accounts, 1):
                tag = " [超级管理员]" if acc.get("is_super") else ""
                f.write(f"账号 #{i}{tag}\n")
                f.write(f"  用户名: {acc.get('username', '')}\n")
                f.write(f"  密  码: {acc.get('password', '')}\n\n")
        saved_files.append(result_path)

    if saved_files:
        _log(f"结果已保存到:", "OK")
        for p in saved_files:
            _log(f"  {p}", "INFO")
    return out_dir


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="光猫超级管理员（CMCCAdmin）密码获取工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  python %(prog)s                                  # 交互式输入账号密码
  python %(prog)s -H 192.168.1.1 -u user -p pass   # 命令行传参
  python %(prog)s --xml-file backup.xml             # 解析本地 XML 文件
  python %(prog)s --no-enable-telnet                # 跳过 Telnet 开启步骤
        """
    )
    parser.add_argument("-H", "--host", default="192.168.1.1",
                        help="光猫 IP 地址 (默认: 192.168.1.1)")
    parser.add_argument("-u", "--user", help="光猫背面标签 USER 用户名（省略则交互输入）")
    parser.add_argument("-p", "--password", help="光猫背面标签 USER 密码（省略则交互输入）")
    parser.add_argument("--telnet-port", type=int, default=23,
                        help="Telnet 端口 (默认: 23)")
    parser.add_argument("--timeout", type=int, default=15,
                        help="操作超时秒数 (默认: 15)")
    parser.add_argument("--no-enable-telnet", action="store_true",
                        help="跳过自动开启 Telnet 步骤（已手动开启时用）")
    parser.add_argument("--xml-file",
                        help="直接解析本地 XML 文件（不走 Telnet 流程）")
    parser.add_argument("--workdir", default="/config/workb",
                        help="光猫上配置目录 (默认: /config/workb)")
    return parser.parse_args()


def main() -> int:
    _print_banner()
    args = parse_args()

    # ===== 快速路径：直接解析本地 XML =====
    if args.xml_file:
        _log(f"解析本地 XML 文件: {args.xml_file}", "INFO")
        try:
            with open(args.xml_file, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
        except Exception as e:
            _log(f"读取文件失败: {e}", "ERR")
            return 2
        accounts = parse_accounts_from_xml(content)
        print_results(accounts, content)
        save_outputs("local_xml", content, accounts)
        return 0 if accounts else 1

    # ===== 完整流程 =====

    # 1. 补全用户输入
    user = args.user
    password = args.password
    if not user:
        try:
            user = input("\033[95m[?]\033[0m 请输入光猫背面 USER 用户名: ").strip()
        except (EOFError, KeyboardInterrupt):
            _log("用户取消输入", "ERR")
            return 1
    if not password:
        try:
            password = getpass.getpass("\033[95m[?]\033[0m 请输入光猫背面 USER 密码: ")
        except (EOFError, KeyboardInterrupt):
            _log("用户取消输入", "ERR")
            return 1

    if not user or not password:
        _log("用户名和密码不能为空", "ERR")
        return 1

    # 2. 可选：自动开启 Telnet 指引
    if not args.no_enable_telnet:
        _print_separator("步骤 1: 开启 Telnet")
        ok = try_enable_telnet(args.host, timeout=args.timeout)
        if not ok:
            _log("Web 管理页面不可达，仍继续尝试 Telnet 连接 ...", "WARN")

    # 3. Telnet 登录 + 获取 XML
    _print_separator("步骤 2: Telnet 连接与登录")
    client = OntTelnetClient(args.host, port=args.telnet_port, timeout=args.timeout)
    try:
        try:
            client.connect()
        except Exception as e:
            _log(f"Telnet 连接失败: {e}", "ERR")
            _log("可能原因：", "ERR")
            _log("  1. Telnet 未开启（请在浏览器中打开 http://" + args.host + "/webcmcc/telnet.html 开启）", "ERR")
            _log("  2. 防火墙拦截了 23 端口", "ERR")
            _log("  3. 光猫 IP 不正确", "ERR")
            return 3

        login_ok = client.login(user, password)
        if not login_ok:
            _log("Telnet 登录失败，请检查背面标签上的 USER 用户名/密码", "ERR")
            return 4

        # 4. 读取 XML
        _print_separator("步骤 3: 获取配置文件")
        xml_content = fetch_backup_xml(client, workdir=args.workdir)
        if not xml_content:
            _log("未能获取 XML 配置内容", "ERR")
            return 5

    finally:
        client.close()
        _log("Telnet 连接已关闭", "INFO")

    # 5. 解析 + 展示 + 保存
    _print_separator("步骤 4: 解析账号密码")
    accounts = parse_accounts_from_xml(xml_content)
    print_results(accounts, xml_content)
    save_outputs(args.host, xml_content, accounts)

    # 6. 退出码
    super_found = any(a.get("is_super") or "CMCCAdmin" in a.get("username", "") for a in accounts)
    if super_found:
        _log("✅ 成功获取超级管理员密码！", "OK")
    elif accounts:
        _log("⚠️  获取到部分账号，但未识别到超级管理员（CMCCAdmin）", "WARN")
    else:
        _log("❌ 未能解析出账号信息，请检查原始 XML 输出", "ERR")

    return 0 if accounts else 6


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print()
        _log("用户中断，退出", "WARN")
        sys.exit(130)
    except Exception as exc:
        _log(f"未预期的错误: {type(exc).__name__}: {exc}", "ERR")
        import traceback
        traceback.print_exc()
        sys.exit(99)
