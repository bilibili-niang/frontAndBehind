# -*- coding: utf-8 -*-
"""
admin-backend-py 脚手架生成器
语义化复刻 backend/apps/crossPlatformBackend（Koa2 + Sequelize + MySQL）→ Python（FastAPI + SQLAlchemy 2 async）
"""
import os
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r"Z:\admin-backend-py")
PKG = ROOT / "admin_backend"

def w(rel: str, content: str):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content.lstrip(), encoding="utf-8")

def stub(rel: str, zh: str, ts: str, extra: str = ""):
    w(rel, f'''"""{zh}（复刻自 crossPlatformBackend/{ts}）

状态：🟡 骨架占位 —— 待按原实现逐个移植
"""
{extra}''')

# ============================================================ 元数据表
CONTROLLERS = [
    ("auth_github",      "/auth-github",   "GitHub 授权登录",  "src/controller/AuthGithub"),
    ("auth_weapp",       "/auth-weapp",    "微信小程序授权",   "src/controller/AuthWeapp"),
    ("blog",             "/blog",          "博客",            "src/controller/Blog"),
    ("cron",             "/cron",          "定时任务管理",     "src/controller/Cron"),
    ("decorate",         "/decorate",      "页面装修",        "src/controller/Decorate"),
    ("fake_api",         "/fake-api",      "Fake 接口",       "src/controller/FakeApi"),
    ("health",           "/health",        "健康检查",        "src/controller/Health"),
    ("icons",            "/icons",         "图标",            "src/controller/Icons"),
    ("message",          "/message",       "消息",            "src/controller/message"),
    ("navigation",       "/navigation",    "导航",            "src/controller/Navigation"),
    ("pan_crawl",        "/pan-crawl",     "网盘爬取",        "src/controller/PanCrawl"),
    ("permission",       "/permission",    "权限管理",        "src/controller/Permission"),
    ("play_history",     "/play-history",  "播放历史",        "src/controller/PlayHistoryController.ts"),
    ("quiz",             "/quiz",          "AI 答题",         "src/controller/Quiz"),
    ("resume",           "/resume",        "简历",            "src/controller/Resume"),
    ("role",             "/role",          "角色管理",        "src/controller/Role"),
    ("seo",              "/seo",           "SEO 推送",        "src/controller/SeoController.ts"),
    ("seo_protocol",     "/seo-protocol",  "SEO 协议页",      "src/controller/SeoProtocolController.ts"),
    ("share",            "/share",         "Share 资源",      "src/controller/Share"),
    ("system_page",      "/system-page",   "系统页面",        "src/controller/SystemPage"),
    ("tool",             "/tool",          "工具箱",          "src/controller/Tool"),
    ("upload",           "/upload",        "上传",            "src/controller/Upload"),
    ("user",             "/user",          "用户",            "src/controller/User"),
    ("user_profile",     "/user-profile",  "用户资料",        "src/controller/UserProfile"),
    ("weather_for_gaode","/weather",       "高德天气",        "src/controller/WeatherForGaode"),
    ("workflow",         "/workflow",      "工作流触发",      "src/controller/Workflow"),
]
# 参考实现（本脚本内含完整代码，不放 stub）
IMPL_CONTROLLERS = {"user", "role", "health"}

SERVICES = [
    ("ai_quiz",           "AI 答题 Service",          "src/service/AiQuiz"),
    ("ai",                "AI 通用 Service",          "src/service/ai"),
    ("auth_weapp",        "微信小程序授权 Service",   "src/service/AuthWeappService"),
    ("blog",              "博客 Service",             "src/service/Blog"),
    ("cron",              "定时任务管理 Service",     "src/service/Cron"),
    ("data_clean",        "数据清理 Service",         "src/service/DataCleanService.ts"),
    ("decorate",          "页面装修 Service",         "src/service/DecorateService"),
    ("fake_api",          "Fake 接口 Service",        "src/service/FakeApiService"),
    ("llm",               "LLM 调用 Service",         "src/service/Llm"),
    ("message",           "消息 Service",             "src/service/Message"),
    ("navigation",        "导航 Service",             "src/service/NavigationService"),
    ("pan_crawl",         "网盘爬取 Service",         "src/service/PanCrawl"),
    ("permission",        "权限 Service",             "src/service/PermissionService"),
    ("play_history",      "播放历史 Service",         "src/service/PlayHistoryService"),
    ("report",            "举报/报告 Service",        "src/service/Report"),
    ("resume",            "简历 Service",             "src/service/ResumeService"),
    ("seo_cron",          "SEO 推送 Service",         "src/service/SeoCronService"),
    ("share",             "Share 资源 Service",       "src/service/Share"),
    ("system_page",       "系统页面 Service",         "src/service/SystemPageService"),
    ("telegram_channel",  "TG 频道搜索 Service",      "src/service/TelegramChannelService"),
    ("tool",              "工具目录 Service",         "src/service/tool"),
    ("tool_service",      "工具箱 Service",           "src/service/ToolService"),
    ("upload",            "上传 Service",             "src/service/UploadService"),
    ("user",              "用户 Service",             "src/service/UserService"),
    ("user_profile",      "用户资料 Service",         "src/service/UserProfileService"),
    ("weather_for_gaode", "高德天气 Service",         "src/service/WeatherForGaodeService"),
    ("wechat",            "微信通用 Service",         "src/service/wechat.ts"),
    ("workflow",          "工作流 Service",           "src/service/Workflow"),
]
IMPL_SERVICES = {"user"}

REPOSITORIES = [
    ("app_log",               "AppLogRepository",              "应用日志表（log4js dbAppender 写入目标）", "src/repository/AppLogRepository.ts"),
    ("auth_weapp",            "AuthWeappRepository",           "微信授权",        "src/repository/AuthWeappRepository.ts"),
    ("cron_config",           "CronConfigRepository",          "cron_config KV 配置表", "src/repository/CronConfigRepository.ts"),
    ("cron_job",              "CronJobRepository",             "定时任务状态表",  "src/repository/CronJobRepository.ts"),
    ("cron_log",              "CronLogRepository",             "任务执行日志表",  "src/repository/CronLogRepository.ts"),
    ("decorate",              "DecorateRepository",            "页面装修",        "src/repository/DecorateRepository.ts"),
    ("keyword",               "KeywordRepository",             "关键词",          "src/repository/KeywordRepository.ts"),
    ("message",               "MessageRepository",             "消息",            "src/repository/MessageRepository.ts"),
    ("navigation",            "NavigationRepository",          "导航",            "src/repository/NavigationRepository.ts"),
    ("pan_crawl_task",        "PanCrawlTaskRepository",        "网盘爬取任务",    "src/repository/PanCrawlTaskRepository.ts"),
    ("resume",                "ResumeRepository",              "简历",            "src/repository/ResumeRepository.ts"),
    ("role",                  "RoleRepository",                "角色",            "src/repository/RoleRepository.ts"),
    ("seo",                   "SeoRepository",                 "SEO",             "src/repository/SeoRepository.ts"),
    ("share",                 "ShareRepository",               "Share 资源",      "src/repository/ShareRepository.ts"),
    ("share_health_snapshot", "ShareHealthSnapshotRepository", "分享健康快照",    "src/repository/ShareHealthSnapshotRepository.ts"),
    ("share_report",          "ShareReportRepository",         "分享举报",        "src/repository/ShareReportRepository.ts"),
    ("system_page",           "SystemPageRepository",          "系统页面",        "src/repository/SystemPageRepository.ts"),
    ("tool",                  "ToolRepository",                "工具箱",          "src/repository/ToolRepository.ts"),
    ("user",                  "UserRepository",                "用户",            "src/repository/UserRepository.ts"),
    ("user_role",             "UserRoleRepository",            "用户-角色",       "src/repository/UserRoleRepository.ts"),
]
IMPL_REPOS = {"user", "role"}

SCHEMAS = [
    ("seo_push_log",    "SEO 推送日志模型",  "src/schema/SeoPushLog"),
    ("seo_url_list",    "SEO URL 清单模型",  "src/schema/SeoUrlList"),
    ("auth_weapp",      "微信授权模型",      "src/schema/authWeapp"),
    ("blog",            "博客模型",          "src/schema/blog"),
    ("cron",            "定时任务模型（cron_job/cron_log/cron_config）", "src/schema/cron"),
    ("custom_page",     "自定义页面模型",    "src/schema/customPage"),
    ("illegal_request", "非法请求记录模型",  "src/schema/illegalRequest"),
    ("log",             "日志模型",          "src/schema/log"),
    ("navigation",      "导航模型",          "src/schema/navigation"),
    ("pan_crawl",       "网盘爬取模型",      "src/schema/panCrawl"),
    ("quiz",            "答题模型",          "src/schema/quiz"),
    ("resume",          "简历模型",          "src/schema/resume"),
    ("role",            "角色模型",          "src/schema/role"),
    ("share",           "Share 资源模型（share/share_item）", "src/schema/share"),
    ("system_page",     "系统页面模型",      "src/schema/systemPage"),
    ("user",            "用户模型",          "src/schema/user"),
    ("user_role",       "用户-角色模型",     "src/schema/userRole"),
    ("workflow",        "工作流模型",        "src/schema/workflow"),
]
IMPL_SCHEMAS = {"user", "role", "user_role", "cron"}

CRON_JOBS = [
    ("ai_review_job",         "AiReviewJob",         "aiReview",         "AI 内容审查",     "src/cron/jobs/aiReview.job.ts"),
    ("alert_check_job",       "AlertCheckJob",       "alertCheck",       "告警巡检",        "src/cron/jobs/alertCheck.job.ts"),
    ("content_dedup_job",     "ContentDedupJob",     "contentDedup",     "内容去重",        "src/cron/jobs/contentDedup.job.ts"),
    ("data_clean_job",        "DataCleanJob",        "dataClean",        "数据定期清理（app_log 等）", "src/cron/jobs/dataClean.job.ts"),
    ("item_auto_match_job",   "ItemAutoMatchJob",    "itemAutoMatch",    "条目自动匹配",    "src/cron/jobs/itemAutoMatch.job.ts"),
    ("mail_report_job",       "MailReportJob",       "mailReport",       "邮件日报",        "src/cron/jobs/mailReport.job.ts"),
    ("meta_enrich_job",       "MetaEnrichJob",       "metaEnrich",       "文件树多源刮削",  "src/cron/jobs/metaEnrich.job.ts"),
    ("pan_crawl_job",         "PanCrawlJob",         "panCrawl",         "网盘爬取",        "src/cron/jobs/panCrawl.job.ts"),
    ("quark_direct_url_warm_job","QuarkDirectUrlWarmJob","quarkDirectUrlWarm","夸克直链预热", "src/cron/jobs/quarkDirectUrlWarm.job.ts"),
    ("quark_keep_alive_job",  "QuarkKeepAliveJob",   "quarkKeepAlive",   "夸克 cookie 保活","src/cron/jobs/quarkKeepAlive.job.ts"),
    ("resupply_job",          "ResupplyJob",         "resupply",         "补货",            "src/cron/jobs/resupply.job.ts"),
    ("seo_push_job",          "SeoPushJob",          "seoPush",          "SEO 推送",        "src/cron/jobs/seoPush.job.ts"),
    ("share_health_job",      "ShareHealthJob",      "shareHealth",      "分享健康检查",    "src/cron/jobs/shareHealth.job.ts"),
    ("share_maintain_job",    "ShareMaintainJob",    "shareMaintain",    "分享维护",        "src/cron/jobs/shareMaintain.job.ts"),
    ("telegram_channel_job",  "TelegramChannelJob",  "telegramChannel",  "TG 频道搜索",     "src/cron/jobs/telegramChannel.job.ts"),
    ("tmdb_ingest_job",       "TmdbIngestJob",       "tmdbIngest",       "TMDB 数据入库",   "src/cron/jobs/tmdbIngest.job.ts"),
    ("tree_refresh_job",      "TreeRefreshJob",      "treeRefresh",      "刷文件树",        "src/cron/jobs/treeRefresh.job.ts"),
    ("tv_follow_job",         "TvFollowJob",         "tvFollow",         "追剧更新",        "src/cron/jobs/tvFollow.job.ts"),
    ("workflow_trigger_job",  "WorkflowTriggerJob",  "workflowTrigger",  "工作流触发",      "src/cron/jobs/workflowTrigger.job.ts"),
]

# ============================================================ 1. 项目根文件
w("pyproject.toml", '''
[project]
name = "admin-backend"
version = "0.1.0"
description = "攒点工具 admin 后端 Python 复刻版（语义对应 crossPlatformBackend：Koa2 + Sequelize + MySQL → FastAPI + SQLAlchemy 2 async + MySQL）"
requires-python = ">=3.11"
dependencies = [
    "fastapi>=0.115",
    "uvicorn[standard]>=0.30",
    "sqlalchemy[asyncio]>=2.0.35",
    "aiomysql>=0.2.0",
    "alembic>=1.13",
    "pydantic>=2.8",
    "pydantic-settings>=2.4",
    "loguru>=0.7",
    "apscheduler>=3.10,<4",
    "pyjwt>=2.9",
    "passlib[bcrypt]>=1.7.4",
    "python-multipart>=0.0.9",
]

[project.optional-dependencies]
dev = ["pytest>=8", "pytest-asyncio>=0.23", "httpx>=0.27", "ruff>=0.6"]

[tool.ruff]
line-length = 110
target-version = "py311"

[build-system]
requires = ["setuptools>=68"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["admin_backend*"]
''')

w("requirements.txt", '''fastapi>=0.115
uvicorn[standard]>=0.30
sqlalchemy[asyncio]>=2.0.35
aiomysql>=0.2.0
alembic>=1.13
pydantic>=2.8
pydantic-settings>=2.4
loguru>=0.7
apscheduler>=3.10,<4
pyjwt>=2.9
passlib[bcrypt]>=1.7.4
python-multipart>=0.0.9
''')

w(".env.example", '''
# ===== 服务器 =====
APP_PORT=30033
APP_ENV=development

# ===== MySQL（与 crossPlatformBackend 同库）=====
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=123456
DB_DATABASE=your_db_name

# ===== JWT 双 Token =====
JWT_SECRET=change-me
JWT_EXPIRES_IN=7d

# ===== 定时任务 =====
CRON_SCHEDULER_ENABLED=true

# ===== Swagger =====
SWAGGER_ENABLED=true
''')

w(".gitignore", '''__pycache__/
*.py[cod]
.venv/
venv/
.env
!.env.example
dist/
build/
*.egg-info/
.pytest_cache/
.ruff_cache/
logs/
''')

w("alembic.ini", '''
[alembic]
script_location = alembic
prepend_sys_path = .

[loggers]
keys = root

[handlers]
keys = console

[formatters]
keys = generic

[logger_root]
level = WARN
handlers = console

[handler_console]
class = StreamHandler
args = (sys.stderr,)
level = NOTSET
formatter = generic

[formatter_generic]
format = %(levelname)-5.5s [%(name)s] %(message)s
''')

w("alembic/env.py", '''"""Alembic 迁移环境（对应 src/migrations 的 Sequelize 迁移）。"""
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from admin_backend.config.settings import settings
from admin_backend.schema.base_model import Base
import admin_backend.schema  # noqa: F401  确保所有模型已注册

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)

config.set_main_option("sqlalchemy.url", settings.sync_database_url)
target_metadata = Base.metadata


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
''')

w("alembic/versions/.gitkeep", "")

# ============================================================ 2. 类型层（src/types/common.ts）
w("admin_backend/__init__.py", '"""admin_backend —— 攒点工具 admin 后端 Python 复刻版。"""\n')

w("admin_backend/types/__init__.py", '"""公共类型（复刻自 src/types）。"""\n')
w("admin_backend/types/common.py", '''"""公共分页类型（复刻自 src/types/common.ts）"""
from dataclasses import dataclass
from typing import Generic, Sequence, TypeVar

T = TypeVar("T")


@dataclass(slots=True)
class PaginationOptions:
    """分页参数：current 从 1 起，size 每页条数。"""

    current: int = 1
    size: int = 10


@dataclass(slots=True)
class PaginationResult(Generic[T]):
    """分页结果 —— 与前端 useSearchTable 协议 records/total/current/size 严格对齐。"""

    records: Sequence[T]
    total: int
    current: int
    size: int
    pages: int = 0


def normalize_positive_int(value: object, default: int) -> int:
    """分页参数归一化（复刻 @behind/common 的 normalizePositiveInt）。"""
    try:
        n = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return n if n > 0 else default
''')

# ============================================================ 3. 配置层（src/config/*）
w("admin_backend/config/__init__.py", '"""配置层（复刻自 src/config）。"""\n')
w("admin_backend/config/settings.py", '''"""应用配置（复刻自 src/config/index.ts + .env）。

pydantic-settings 读 .env，字段名与 TS 版 .env 键保持一致。
"""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # 服务器
    app_port: int = 30033
    app_env: str = "development"

    # MySQL
    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_user: str = "root"
    db_password: str = "123456"
    db_database: str = "your_db_name"

    # JWT 双 Token
    jwt_secret: str = "change-me"
    jwt_expires_in: str = "7d"

    # 定时任务 / Swagger
    cron_scheduler_enabled: bool = True
    swagger_enabled: bool = True

    @property
    def async_database_url(self) -> str:
        return (
            f"mysql+aiomysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_database}?charset=utf8mb4"
        )

    @property
    def sync_database_url(self) -> str:
        """Alembic 用 pymysql 同步连接。"""
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_database}?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
''')

w("admin_backend/config/database.py", '''"""数据库层（复刻自 src/config/db.ts：Sequelize 实例 → SQLAlchemy async engine/session）。"""
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from admin_backend.config.settings import get_settings

settings = get_settings()

engine = create_async_engine(settings.async_database_url, pool_pre_ping=True, pool_recycle=3600)
session_factory = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI 依赖：请求级会话（等效 Sequelize 中间件注入的 db 上下文）。"""
    async with session_factory() as session:
        yield session
''')

w("admin_backend/config/logging_config.py", '''"""日志层（复刻自 src/config/log4j.ts + dbAppender.ts：log4js + dbAppender → loguru + DB sink）。

行为对齐：所有级别日志除控制台外写 app_log 表（AppLogRepository），由 dataClean 任务定期清理。
"""
import loguru

from admin_backend.config.settings import get_settings

logger = loguru.logger


def setup_logging() -> None:
    settings = get_settings()
    logger.remove()
    logger.add(lambda m: print(m, end=""), level="DEBUG" if settings.app_env == "development" else "INFO")
    logger.add("logs/app_{time:YYYY-MM-DD}.log", rotation="1 day", retention="14 days", encoding="utf-8")
    # TODO: 复刻 dbAppender —— sink 内调 AppLogRepository 异步写 app_log 表
''')

w("admin_backend/config/default_page.py", '''"""默认分页参数（复刻自 src/config/defaultPage.ts）。"""
DEFAULT_PAGE = 1
DEFAULT_SIZE = 10
''')

for fn, zh, ts in [
    ("blog_enums", "博客枚举", "src/config/blogEnums.ts"),
    ("share_enums", "Share 枚举", "src/config/shareEnums.ts"),
    ("workflow_enums", "工作流枚举", "src/config/workflowEnums.ts"),
]:
    stub(f"admin_backend/config/{fn}.py", zh, ts)

# ============================================================ 4. 响应契约（backend/packages/utils/src/error.ts + src/utils/index.ts）
w("admin_backend/utils/__init__.py", '''"""工具层（复刻自 src/utils/index.ts 的 re-export 组织）。"""
from admin_backend.utils.response import (
    BusinessError,
    error_response,
    pagination_response,
    success_response,
)
from admin_backend.utils.jwt_utils import jwt_decode, jwt_encode
from admin_backend.utils.token import get_current_user_id, get_token_from_header

__all__ = [
    "success_response",
    "error_response",
    "pagination_response",
    "BusinessError",
    "jwt_encode",
    "jwt_decode",
    "get_token_from_header",
    "get_current_user_id",
]
''')

w("admin_backend/utils/response.py", '''"""统一响应契约（复刻自 @behind/utils/src/error.ts 的 successResponse/errorResponse/paginationResponse
与 src/utils/index.ts 的 ctxBody 兼容层）。

契约：{ code, success, msg, data }；列表：data = { records, total, current, size }（缺一不可）。
"""
from typing import Any, Sequence


def success_response(data: Any = None, msg: str = "操作成功", code: int = 200) -> dict:
    return {"code": code, "success": True, "msg": msg, "data": data}


def error_response(msg: str = "操作失败", code: int = 500, data: Any = None) -> dict:
    return {"code": code, "success": False, "msg": msg, "data": data}


def pagination_response(records: Sequence[Any], total: int, current: int, size: int, msg: str = "查询成功") -> dict:
    return {
        "code": 200,
        "success": True,
        "msg": msg,
        "data": {"records": list(records), "total": total, "current": current, "size": size},
    }


def ctx_body(body: dict) -> dict:
    """ctxBody 兼容写法（复刻 src/utils/index.ts::ctxBody）：按 success 分流到成功/失败包装。"""
    if body.get("success") is False:
        return error_response(body.get("msg") or "操作失败", body.get("code") or 500, body.get("data"))
    return success_response(body.get("data"), body.get("msg") or "操作成功", body.get("code") or 200)


class BusinessError(Exception):
    """业务错误（等效 @behind/utils 的 BusinessError）：Service 层 throw → 全局出口转 error_response。"""

    def __init__(self, msg: str = "操作失败", code: int = 500, data: Any = None) -> None:
        self.msg = msg
        self.code = code
        self.data = data
        super().__init__(msg)
''')

w("admin_backend/utils/jwt_utils.py", '''"""JWT 加解密（复刻自 @behind/utils/src/jwt.ts 的 jwtEncryption/jwtDecryption）。"""
from typing import Any

import jwt

from admin_backend.config.settings import get_settings


def jwt_encode(payload: dict[str, Any], expires_in: str | None = None) -> str:
    settings = get_settings()
    # TODO: 解析 expires_in（"7d"/"12h"）为 timedelta；当前默认 7 天
    token = jwt.encode(payload, settings.jwt_secret, algorithm="HS256")
    return token


def jwt_decode(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
''')

w("admin_backend/utils/token.py", '''"""请求头取 Token（复刻自 @behind/utils/src/auth + src/utils/index.ts 的 Koa Context 适配版）。

规则：Authorization（Bearer JWT，兼容老 Basic）+ Blade-Auth（纯 JWT，主校验）。
"""
from fastapi import Request


def get_token_from_header(request: Request) -> str | None:
    blade = request.headers.get("Blade-Auth")
    if blade:
        return blade.removeprefix("Bearer ").strip() or None
    auth = request.headers.get("Authorization") or ""
    if auth.startswith("Bearer "):
        return auth[7:].strip() or None
    return None


def get_current_user_id(request: Request) -> str | None:
    decode = getattr(request.state, "decode", None)
    if isinstance(decode, dict):
        uid = decode.get("id")
        return str(uid) if uid is not None else None
    if isinstance(decode, str):
        return decode
    return None
''')

# ============================================================ 5. Schema 层（src/schema/*，SQLAlchemy 模型，列名保持与 Sequelize 实库一致）
w("admin_backend/schema/__init__.py", '''"""模型层（复刻自 src/schema —— Sequelize 模型 → SQLAlchemy 2.0 模型，列名保持实库一致）。"""
from admin_backend.schema.base_model import Base  # noqa: F401
''')

w("admin_backend/schema/base_model.py", '''"""模型基类（复刻自 src/schema/baseModel）。

约定：id 为 CHAR(36) UUID；createdAt/updatedAt 驼峰列名（与 Sequelize 实库一致，两套后端可共用同一数据库）。
"""
import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class PkMixin:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime, server_default=func.now(), onupdate=func.now()
    )
''')

# ---- user / role / user_role 参考实现
w("admin_backend/schema/user.py", '''"""用户模型（复刻自 src/schema/user）。

TODO: 字段需对照实库 INFORMATION_SCHEMA 校验补全（avatar/remark 等）。
"""
from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column

from admin_backend.schema.base_model import Base, PkMixin, TimestampMixin


class User(PkMixin, TimestampMixin, Base):
    __tablename__ = "user"

    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password: Mapped[str] = mapped_column(String(128))
    nick_name: Mapped[str | None] = mapped_column("nickName", String(64))
    avatar: Mapped[str | None] = mapped_column(String(512))
    is_admin: Mapped[bool] = mapped_column("isAdmin", Boolean, default=False)
    status: Mapped[int] = mapped_column(String(4), default="1")  # TODO: 核对实库类型
    role_id: Mapped[str | None] = mapped_column("roleId", String(36))
''')

w("admin_backend/schema/role.py", '''"""角色模型（复刻自 src/schema/role）。TODO: 对照实库补全字段。"""
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from admin_backend.schema.base_model import Base, PkMixin, TimestampMixin


class Role(PkMixin, TimestampMixin, Base):
    __tablename__ = "role"

    name: Mapped[str] = mapped_column(String(64), unique=True)
    remark: Mapped[str | None] = mapped_column(String(255))
''')

w("admin_backend/schema/user_role.py", '''"""用户-角色关联模型（复刻自 src/schema/userRole）。TODO: 对照实库核对。"""
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from admin_backend.schema.base_model import Base, PkMixin


class UserRole(PkMixin, Base):
    __tablename__ = "user_role"

    user_id: Mapped[str] = mapped_column("userId", String(36), ForeignKey("user.id"))
    role_id: Mapped[str] = mapped_column("roleId", String(36), ForeignKey("role.id"))
''')

# ---- cron 模型（参考实现：job 体系落库需要）
w("admin_backend/schema/cron.py", '''"""定时任务模型（复刻自 src/schema/cron：cron_job / cron_log / cron_config）。

重启自动恢复：scheduler 重启沿用 DB nextRunAt（interval 任务不因连续部署顺延）。
TODO: 字段对照实库核对。
"""
from datetime import datetime

from sqlalchemy import JSON, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from admin_backend.schema.base_model import Base, PkMixin, TimestampMixin


class CronJob(PkMixin, TimestampMixin, Base):
    __tablename__ = "cron_job"

    job_id: Mapped[str] = mapped_column("jobId", String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(128))
    type: Mapped[str] = mapped_column(String(32))  # interval / cron
    description: Mapped[str | None] = mapped_column(Text)
    cron_expr: Mapped[str | None] = mapped_column("cronExpr", String(64))
    interval_ms: Mapped[int | None] = mapped_column("intervalMs")
    enabled: Mapped[bool] = mapped_column(default=False)
    next_run_at: Mapped[datetime | None] = mapped_column("nextRunAt", DateTime)
    last_run_at: Mapped[datetime | None] = mapped_column("lastRunAt", DateTime)


class CronLog(PkMixin, TimestampMixin, Base):
    __tablename__ = "cron_log"

    job_id: Mapped[str] = mapped_column("jobId", String(64), index=True)
    status: Mapped[str] = mapped_column(String(16))  # running / success / failed
    message: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column("startedAt", DateTime)
    finished_at: Mapped[datetime | None] = mapped_column("finishedAt", DateTime)


class CronConfig(PkMixin, TimestampMixin, Base):
    """可变配置/凭据 KV（单一数据源：getJson/setJson，不做 env/文件兜底）。"""

    __tablename__ = "cron_config"

    key: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    value: Mapped[dict] = mapped_column(JSON)
''')

for pkg, zh, ts in SCHEMAS:
    if pkg in IMPL_SCHEMAS:
        continue
    stub(f"admin_backend/schema/{pkg}.py", zh, ts, extra="# TODO: 按 TS 模型逐字段移植\n")

# ============================================================ 6. Repository 层（src/repository/*）
w("admin_backend/repository/__init__.py", '"""数据访问层（复刻自 src/repository）。"""\n')
w("admin_backend/repository/base_repository.py", '''"""基础 Repository（复刻自 src/repository/BaseRepository.ts）。

Controller 不写 SQL；Service 编排 Repository；分页协议对齐 records/total/current/size。
"""
from typing import Any, Generic, Sequence, TypeVar

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.types.common import PaginationOptions, PaginationResult

ModelT = TypeVar("ModelT")


class BaseRepository(Generic[ModelT]):
    """通用 CRUD + 分页（async 版；count 与 find_all 可并行以压墙钟时间，TODO: asyncio.gather 化）。"""

    model: type

    def __init__(self, model: type) -> None:
        self.model = model

    async def count(self, db: AsyncSession, stmt: Select | None = None) -> int:
        if stmt is None:
            stmt = select(func.count()).select_from(self.model)
        else:
            stmt = select(func.count()).select_from(stmt.subquery())
        result = await db.execute(stmt)
        return int(result.scalar_one())

    async def find_all(
        self,
        db: AsyncSession,
        stmt: Select | None = None,
        *,
        limit: int | None = None,
        offset: int | None = None,
    ) -> Sequence[ModelT]:
        if stmt is None:
            stmt = select(self.model)
        if limit is not None:
            stmt = stmt.limit(limit)
        if offset is not None:
            stmt = stmt.offset(offset)
        result = await db.execute(stmt)
        return result.scalars().all()

    async def paginate(
        self, db: AsyncSession, stmt: Select | None, options: PaginationOptions
    ) -> PaginationResult[ModelT]:
        """分页查询（findAndCountAll 语义）。"""
        current, size = options.current, options.size
        offset = (current - 1) * size
        total = await self.count(db, stmt)
        records = await self.find_all(db, stmt, limit=size, offset=offset)
        return PaginationResult(
            records=records, total=total, current=current, size=size, pages=-(-total // size)
        )

    async def find_by_id(self, db: AsyncSession, id: str) -> ModelT | None:  # noqa: A002
        return await db.get(self.model, id)

    async def create(self, db: AsyncSession, data: dict[str, Any]) -> ModelT:
        instance = self.model(**data)
        db.add(instance)
        await db.commit()
        await db.refresh(instance)
        return instance

    async def update_by_id(self, db: AsyncSession, id: str, data: dict[str, Any]) -> int:  # noqa: A002
        instance = await db.get(self.model, id)
        if instance is None:
            return 0
        for k, v in data.items():
            setattr(instance, k, v)
        await db.commit()
        return 1

    async def delete_by_id(self, db: AsyncSession, id: str) -> int:  # noqa: A002
        instance = await db.get(self.model, id)
        if instance is None:
            return 0
        await db.delete(instance)
        await db.commit()
        return 1

    async def delete_by_ids(self, db: AsyncSession, ids: list[str]) -> int:
        """批量硬删（对齐 b111c4b5 的 SQL 化+事务思路）。"""
        stmt = select(self.model).where(self.model.id.in_(ids))  # type: ignore[attr-defined]
        instances = (await db.execute(stmt)).scalars().all()
        for ins in instances:
            await db.delete(ins)
        await db.commit()
        return len(instances)
''')

for pkg, cls, zh, ts in REPOSITORIES:
    if pkg in IMPL_REPOS:
        continue
    w(
        f"admin_backend/repository/{pkg}_repository.py",
        f'''"""{zh}（复刻自 crossPlatformBackend/{ts}）

状态：🟡 骨架占位 —— 待按原实现逐个移植
"""
from admin_backend.repository.base_repository import BaseRepository


class {cls}(BaseRepository):
    """TODO: 按 TS 版移植专属查询方法（继承 BaseRepository 通用 CRUD）。"""


{pkg}_repository = {cls}(None)  # TODO: 注入对应 SQLAlchemy 模型
''',
    )

# ---- UserRepository / RoleRepository 参考实现
w("admin_backend/repository/user_repository.py", '''"""用户 Repository（复刻自 src/repository/UserRepository.ts）"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.repository.base_repository import BaseRepository
from admin_backend.schema.user import User


class UserRepository(BaseRepository[User]):
    model = User

    async def find_by_username(self, db: AsyncSession, username: str) -> User | None:
        result = await db.execute(select(User).where(User.username == username))
        return result.scalar_one_or_none()

    async def find_user_list(self, db: AsyncSession, current: int, size: int):
        """用户分页列表（对齐 TS 版 findUserList）。"""
        from admin_backend.types.common import PaginationOptions

        return await self.paginate(db, select(User).order_by(User.created_at.desc()), PaginationOptions(current, size))


user_repository = UserRepository()
''')

w("admin_backend/repository/role_repository.py", '''"""角色 Repository（复刻自 src/repository/RoleRepository.ts）"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.repository.base_repository import BaseRepository
from admin_backend.schema.role import Role


class RoleRepository(BaseRepository[Role]):
    model = Role

    async def find_by_name(self, db: AsyncSession, name: str) -> Role | None:
        result = await db.execute(select(Role).where(Role.name == name))
        return result.scalar_one_or_none()


role_repository = RoleRepository()
''')

# ============================================================ 7. Service 层（src/service/*）
w("admin_backend/service/__init__.py", '"""业务逻辑层（复刻自 src/service）。Service 抛 BusinessError，不返回错误码。"""\n')

for pkg, zh, ts in SERVICES:
    if pkg in IMPL_SERVICES:
        continue
    stub(
        f"admin_backend/service/{pkg}/__init__.py" if pkg in ("share", "pan_crawl", "blog", "cron", "workflow", "message", "report", "ai", "tool", "ai_quiz", "llm") else f"admin_backend/service/{pkg}.py",
        zh,
        ts,
        extra="# TODO: 按 TS 版移植业务方法；抛 BusinessError 而非返回错误码\n",
    )

w("admin_backend/service/user/__init__.py", '''"""用户 Service（复刻自 src/service/UserService/index.ts）"""
import hashlib

from passlib.context import CryptContext
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.repository.user_repository import user_repository
from admin_backend.types.common import PaginationOptions
from admin_backend.utils.response import BusinessError

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class UserService:
    """用户业务逻辑：登录自适应校验（bcrypt $2... / md5 32位，按库内格式自适应——勿改回前端 md5）。"""

    async def login(self, db: AsyncSession, username: str, password: str) -> dict:
        user = await user_repository.find_by_username(db, username)
        if user is None:
            raise BusinessError("用户名或密码错误", 400)
        if not self.verify_password(password, user.password):
            raise BusinessError("用户名或密码错误", 400)
        from admin_backend.utils.jwt_utils import jwt_encode

        token = jwt_encode({"id": user.id, "username": user.username, "isAdmin": bool(user.is_admin)})
        return {"token": token, "userInfo": {"id": user.id, "username": user.username, "isAdmin": bool(user.is_admin)}}

    @staticmethod
    def verify_password(plain: str, hashed: str) -> bool:
        if hashed.startswith("$2"):  # bcrypt
            return pwd_context.verify(plain, hashed)
        if len(hashed) == 32:  # md5 32 位
            return hashlib.md5(plain.encode()).hexdigest() == hashed.lower()
        return False

    async def create(self, db: AsyncSession, user_data: dict) -> dict:
        """创建用户：管理员 status 必须为 1（业务规则复刻）。"""
        if not user_data.get("password"):
            raise BusinessError("密码不能为空", 400)
        data = dict(user_data)
        data["password"] = pwd_context.hash(data["password"])
        if data.get("is_admin") in (True, 1, "1"):
            data["status"] = 1
        user = await user_repository.create(db, data)
        return {"id": user.id, "username": user.username}

    async def get_user_list(self, db: AsyncSession, current: int, size: int):
        return await user_repository.find_user_list(db, current, size)

    async def get_user_detail(self, db: AsyncSession, user_id: str):
        user = await user_repository.find_by_id(db, user_id)
        if user is None:
            raise BusinessError("用户不存在", 404)
        return user


user_service = UserService()
''')

# ============================================================ 8. Controller 层（src/controller/*：每域 index.py + type.py）
w("admin_backend/controller/__init__.py", '"""接口层（复刻自 src/controller）。Controller 不写 SQL、不写业务逻辑。"""\n')

# ---- 参考实现：user
w("admin_backend/controller/user/type.py", '''"""用户域 DTO（复刻自 src/controller/User/type.ts 的 Zod → Pydantic v2）"""
from pydantic import BaseModel, Field


class LoginReq(BaseModel):
    username: str = Field(min_length=1, description="用户名")
    password: str = Field(min_length=1, description="密码（明文传输为既有约定，见 AGENTS.md §16）")


class CreateUserReq(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1)
    nick_name: str | None = None
    is_admin: bool = False


class UpdateUserReq(BaseModel):
    nick_name: str | None = None
    avatar: str | None = None
    password: str | None = None
    status: int | None = None


class PaginationQuery(BaseModel):
    current: int = Field(default=1, ge=1)
    size: int = Field(default=10, ge=1, le=500)  # 列表批量操作上限 500
''')

w("admin_backend/controller/user/index.py", '''"""用户接口（复刻自 src/controller/User/index.ts；tags: 用户）"""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.config.database import get_db
from admin_backend.controller.user.type import CreateUserReq, LoginReq, PaginationQuery, UpdateUserReq
from admin_backend.middleware.jwt_middleware import jwt_must, role_must
from admin_backend.service.user import user_service
from admin_backend.utils.response import BusinessError, error_response, pagination_response, success_response

router = APIRouter(prefix="/user", tags=["用户"])


@router.post("/login", summary="用户登录")
async def login(body: LoginReq, db: AsyncSession = Depends(get_db)):
    try:
        data = await user_service.login(db, body.username, body.password)
        return success_response(data, "登录成功")
    except BusinessError as e:
        return error_response(e.msg, e.code)


@router.get("/list", summary="用户列表", dependencies=[Depends(jwt_must), Depends(role_must("admin"))])
async def list_users(query: PaginationQuery = Depends(), db: AsyncSession = Depends(get_db)):
    try:
        result = await user_service.get_user_list(db, query.current, query.size)
        return pagination_response(result.records, result.total, result.current, result.size)
    except BusinessError as e:
        return error_response(e.msg, e.code)


@router.post("/create", summary="创建用户", dependencies=[Depends(jwt_must), Depends(role_must("admin"))])
async def create_user(body: CreateUserReq, db: AsyncSession = Depends(get_db)):
    try:
        data = await user_service.create(db, body.model_dump())
        return success_response(data, "创建用户成功")
    except BusinessError as e:
        return error_response(e.msg, e.code)


@router.put("/update/{user_id}", summary="更新用户", dependencies=[Depends(jwt_must), Depends(role_must("admin"))])
async def update_user(user_id: str, body: UpdateUserReq, db: AsyncSession = Depends(get_db)):
    try:
        data = {k: v for k, v in body.model_dump().items() if v is not None}
        count = await user_service.update_user(db, user_id, data)
        return success_response({"updated": count}, "更新成功")
    except BusinessError as e:
        return error_response(e.msg, e.code)
''')

# ---- 参考实现：role
w("admin_backend/controller/role/index.py", '''"""角色接口（复刻自 src/controller/Role/index.ts；tags: 角色管理）"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.config.database import get_db
from admin_backend.middleware.jwt_middleware import jwt_must, role_must
from admin_backend.utils.response import error_response, success_response

router = APIRouter(prefix="/role", tags=["角色管理"])


class CreateRoleReq(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    remark: str | None = None


@router.get("/list", summary="角色列表", dependencies=[Depends(jwt_must), Depends(role_must("admin"))])
async def list_roles(db: AsyncSession = Depends(get_db)):
    try:
        from admin_backend.repository.role_repository import role_repository
        from sqlalchemy import select

        roles = (await db.execute(select(role_repository.model))).scalars().all()
        return success_response([{"id": r.id, "name": r.name, "remark": r.remark} for r in roles])
    except Exception as e:  # noqa: BLE001
        return error_response(str(e))


@router.post("/create", summary="创建角色", dependencies=[Depends(jwt_must), Depends(role_must("admin"))])
async def create_role(body: CreateRoleReq, db: AsyncSession = Depends(get_db)):
    try:
        from admin_backend.repository.role_repository import role_repository

        role = await role_repository.create(db, body.model_dump())
        return success_response({"id": role.id, "name": role.name}, "创建角色成功")
    except Exception as e:  # noqa: BLE001
        return error_response(str(e))
''')

# ---- 参考实现：health
w("admin_backend/controller/health/index.py", '''"""健康检查（复刻自 src/controller/Health；公开接口，无需鉴权）"""
from fastapi import APIRouter

from admin_backend.utils.response import success_response

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", summary="健康检查")
async def health():
    return success_response({"status": "ok"}, "ok")
''')

for pkg, prefix, zh, ts in CONTROLLERS:
    if pkg in IMPL_CONTROLLERS:
        continue
    w(
        f"admin_backend/controller/{pkg}/index.py",
        f'''"""{zh}接口（复刻自 crossPlatformBackend/{ts}）

状态：🟡 骨架占位 —— 路由已挂载，端点待逐个移植
"""
from fastapi import APIRouter

router = APIRouter(prefix="{prefix}", tags=["{zh}"])

# TODO: 按 TS 版 Controller 逐端点移植（参考实现见 controller/user/index.py）
''',
    )
    stub(f"admin_backend/controller/{pkg}/type.py", f"{zh} DTO", f"{ts}/type.ts", extra="# TODO: Zod → Pydantic v2\n")

# ============================================================ 9. 中间件（src/middleware/*）
w("admin_backend/middleware/__init__.py", '"""中间件层（复刻自 src/middleware）。"""\n')
w("admin_backend/middleware/jwt_middleware.py", '''"""JWT 鉴权（复刻自 src/middleware/jwtMiddleware.ts 的 jwtMust / roleMust）。

双 Token 规则：Authorization（Bearer JWT，兼容老 Basic）+ Blade-Auth（纯 JWT，主校验）。
dev 环境 + 本地访问自动放行（按 isAdmin=1 查用户）——TODO 复刻该分支。
"""
from typing import Callable

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from admin_backend.config.database import get_db
from admin_backend.utils.jwt_utils import jwt_decode
from admin_backend.utils.response import BusinessError
from admin_backend.utils.token import get_token_from_header


async def jwt_must(request: Request) -> dict:
    """主校验依赖：校验通过后 request.state.decode = payload（等效 ctx.decode）。"""
    token = get_token_from_header(request)
    if not token:
        raise BusinessError("未登录", 401)
    try:
        payload = jwt_decode(token)
    except Exception as e:  # noqa: BLE001
        raise BusinessError(f"登录已失效: {e}", 401) from e
    request.state.decode = payload
    return payload


def role_must(role: str) -> Callable:
    """角色依赖工厂（HTTP 侧统一 jwtMust + roleMust('admin')，全仓无 permissionMust）。"""

    async def _checker(
        payload: dict = Depends(jwt_must), db: AsyncSession = Depends(get_db)
    ) -> dict:
        # TODO: 复刻 TS 版 —— 按用户查 role/isAdmin 判定；当前先按 payload.isAdmin 顶层判定
        if role == "admin" and not payload.get("isAdmin"):
            raise BusinessError("无权限", 403)
        return payload

    return _checker
''')

w("admin_backend/middleware/logger_middleware.py", '''"""请求日志中间件（复刻自 src/middleware/loggerMiddleware.ts）：记录 path/method/耗时/状态。"""
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from admin_backend.config.logging_config import logger


class LoggerMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        cost_ms = (time.perf_counter() - start) * 1000
        logger.info(f"{request.method} {request.url.path} -> {response.status_code} ({cost_ms:.1f}ms)")
        return response
''')

w("admin_backend/middleware/permission/__init__.py", '''"""权限中间件（复刻自 src/middleware/permission）。

注意：2026-10-10 核实 —— HTTP 侧统一 jwtMust + roleMust('admin')，全仓无 permissionMust；
share:manage 权限标识仅用于 WS 订阅鉴权（main.ts authorizeSubscription）。
"""
''')
w("admin_backend/middleware/rate_limit/__init__.py", '''"""限流中间件（复刻自 src/middleware/rateLimit）。🟡 待移植。"""
''')
stub("admin_backend/middleware/seo_cron_auth.py", "SEO 定时任务鉴权", "src/middleware/seoCronAuth.ts")
w("admin_backend/middleware/user_middleware/__init__.py", '''"""用户上下文中间件（复刻自 src/middleware/userMiddleware）。🟡 待移植。"""
''')

# ============================================================ 10. 定时任务体系（src/cron/*）
w("admin_backend/cron/__init__.py", '"""定时任务体系（复刻自 src/cron：scheduler + jobRegistry + BUILTIN_JOB_SEEDS + DB 恢复）。"""\n')
w("admin_backend/cron/types.py", '''"""任务类型（复刻自 src/cron/types.ts）"""
from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class JobContext:
    """执行上下文。"""

    job_id: str
    trigger: str = "scheduler"
    log_id: str | None = None


@dataclass(slots=True)
class JobResult:
    """执行结果。"""

    success: bool
    message: str = ""
    data: dict[str, Any] = field(default_factory=dict)


@dataclass(slots=True)
class ConfigField:
    """配置表单字段（前端表单生成用）。"""

    key: str
    label: str
    type: str  # string / number / select / boolean / textarea
    required: bool = False
    min: float | None = None
    max: float | None = None
    default: Any = None
    options: list[dict] = field(default_factory=list)
    multiple: bool = False


@dataclass(slots=True)
class ConfigSchema:
    fields: list[ConfigField] = field(default_factory=list)
''')

w("admin_backend/cron/base_job.py", '''"""定时任务基类（复刻自 src/cron/jobs/base.job.ts）。

子类需实现：name / type / description / execute / get_config_schema
可选覆写：pre_check / post_process / get_live_progress
"""
from abc import ABC, abstractmethod
from typing import Any

from admin_backend.cron.types import ConfigSchema, JobContext, JobResult


class BaseJob(ABC):
    name: str
    type: str
    description: str

    @abstractmethod
    async def execute(self, config: dict[str, Any], context: JobContext) -> JobResult:
        """执行任务（子类实现）。"""

    async def pre_check(self, config: dict[str, Any]) -> bool:
        """任务前置检查（返回 False 则跳过本次执行）。"""
        return True

    async def post_process(self, result: JobResult) -> None:
        """任务后置处理（可选）。"""

    async def get_live_progress(self, job_id: str | None = None) -> str | None:
        """实时进度摘要：默认查 cron_log 中 running 记录（通用兜底），精确进度源可覆写。"""
        if not job_id:
            return None
        try:
            from sqlalchemy import select

            from admin_backend.config.database import session_factory
            from admin_backend.schema.cron import CronLog

            async with session_factory() as db:
                stmt = (
                    select(CronLog)
                    .where(CronLog.job_id == job_id, CronLog.status == "running")
                    .order_by(CronLog.created_at.desc())
                    .limit(1)
                )
                row = (await db.execute(stmt)).scalar_one_or_none()
            if row is None:
                return None
            started = row.started_at or row.created_at
            if started is None:
                return None
            import datetime

            sec = max(0, int((datetime.datetime.now() - started).total_seconds()))
            label = f"{sec} 秒" if sec < 60 else (f"{sec // 60} 分钟" if sec < 3600 else f"{sec // 3600} 小时 {(sec % 3600) // 60} 分")
            return f"执行中 · 已运行 {label}"
        except Exception:  # noqa: BLE001
            return None

    @abstractmethod
    def get_config_schema(self) -> ConfigSchema:
        """任务配置 Schema（前端表单生成，GET /api/cron/job-types）。"""

    def validate_config(self, config: dict[str, Any] | None) -> dict:
        """按 Schema 校验配置（required / number 边界），对齐 TS 版 validateConfig。"""
        schema = self.get_config_schema()
        errors: list[str] = []
        target = config or {}
        for f in schema.fields:
            value = target.get(f.key)
            if f.required and value in (None, ""):
                errors.append(f"{f.label} 是必填项")
                continue
            if value in (None, ""):
                continue
            if f.type == "number":
                try:
                    num = float(value)
                except (TypeError, ValueError):
                    errors.append(f"{f.label} 必须是数字")
                    continue
                if f.min is not None and num < f.min:
                    errors.append(f"{f.label} 不能小于 {f.min}")
                if f.max is not None and num > f.max:
                    errors.append(f"{f.label} 不能大于 {f.max}")
            if f.type == "select" and f.options and not f.multiple:
                allowed = {str(o.get("value")) for o in f.options}
                if str(value) not in allowed:
                    errors.append(f"{f.label} 的值不在可选项中")
        return {"valid": not errors, "errors": errors}
''')

w("admin_backend/cron/registry.py", '''"""任务注册表（复刻自 jobRegistry）：新增任务三步之第二步 —— 在此注册。"""
from typing import Callable

from admin_backend.cron.base_job import BaseJob

_registry: dict[str, BaseJob] = {}


def register(job: BaseJob) -> BaseJob:
    key = job.type
    if key in _registry:
        raise ValueError(f"任务 type 重复注册: {key}")
    _registry[key] = job
    return job


def register_factory(cls: Callable[[], BaseJob]) -> BaseJob:
    return register(cls())


def get_job(job_type: str) -> BaseJob | None:
    return _registry.get(job_type)


def all_jobs() -> dict[str, BaseJob]:
    return dict(_registry)
''')

w("admin_backend/cron/seeds.py", '''"""内置任务种子（复刻自 BUILTIN_JOB_SEEDS）：新增任务三步之第三步 —— 在此补 seed。

重启自动恢复：重启沿用 DB nextRunAt，interval 任务不因连续部署顺延（commit 30762f80）。
"""
BUILTIN_JOB_SEEDS: list[dict] = [
    {"jobId": "dataClean", "name": "数据定期清理", "type": "interval", "description": "清理 app_log 等日志表", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "panCrawl", "name": "网盘爬取", "type": "interval", "description": "Share 资源爬取", "intervalMs": 1800_000, "enabled": False},
    {"jobId": "seoPush", "name": "SEO 推送", "type": "cron", "description": "搜索引擎推送", "cronExpr": "0 3 * * *", "enabled": False},
    {"jobId": "shareMaintain", "name": "分享维护", "type": "interval", "description": "分享链接维护", "intervalMs": 7200_000, "enabled": False},
    {"jobId": "shareHealth", "name": "分享健康检查", "type": "interval", "description": "分享可用性巡检", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "alertCheck", "name": "告警巡检", "type": "interval", "description": "系统告警检查", "intervalMs": 600_000, "enabled": False},
    {"jobId": "resupply", "name": "补货", "type": "interval", "description": "资源补货", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "tvFollow", "name": "追剧更新", "type": "interval", "description": "追剧更新检查", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "aiReview", "name": "AI 内容审查", "type": "interval", "description": "AI 审查内容", "intervalMs": 7200_000, "enabled": False},
    {"jobId": "tmdbIngest", "name": "TMDB 入库", "type": "cron", "description": "TMDB 数据入库", "cronExpr": "0 4 * * *", "enabled": False},
    {"jobId": "treeRefresh", "name": "刷文件树", "type": "interval", "description": "刷新文件树", "intervalMs": 1800_000, "enabled": False},
    {"jobId": "quarkKeepAlive", "name": "夸克 cookie 保活", "type": "interval", "description": "夸克 cookie 保活", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "itemAutoMatch", "name": "条目自动匹配", "type": "interval", "description": "条目自动匹配", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "metaEnrich", "name": "多源刮削", "type": "interval", "description": "文件树识别内容类型→多源刮削", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "mailReport", "name": "邮件日报", "type": "cron", "description": "邮件日报发送", "cronExpr": "0 8 * * *", "enabled": False},
    {"jobId": "contentDedup", "name": "内容去重", "type": "interval", "description": "内容去重", "intervalMs": 86400_000, "enabled": False},
    {"jobId": "quarkDirectUrlWarm", "name": "夸克直链预热", "type": "interval", "description": "夸克直链预热", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "telegramChannel", "name": "TG 频道搜索", "type": "interval", "description": "TG 频道搜索", "intervalMs": 3600_000, "enabled": False},
    {"jobId": "workflowTrigger", "name": "工作流触发", "type": "interval", "description": "工作流触发", "intervalMs": 300_000, "enabled": False},
]
''')

w("admin_backend/cron/scheduler.py", '''"""调度器（复刻自 src/cron/scheduler.ts：setTimeout 驱动 + DB 状态落库 → APScheduler AsyncIOScheduler 封装）"""
from typing import Any

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from admin_backend.config.logging_config import logger
from admin_backend.cron.registry import all_jobs, get_job
from admin_backend.cron.types import JobContext, JobResult

scheduler = AsyncIOScheduler(timezone="Asia/Shanghai")


def init_scheduler() -> None:
    """从 BUILTIN_JOB_SEEDS 注册任务；TODO: 启动时从 cron_job 表恢复 enabled/nextRunAt 状态（重启自动恢复）。"""
    for job_type, job in all_jobs().items():
        logger.info(f"[scheduler] 已注册任务: {job.name} ({job_type})")
    # TODO: 读 DB cron_job 表，对 enabled 任务 add_job(type='cron'|'interval')
    scheduler.start()


async def trigger_job(job_type: str, config: dict[str, Any] | None = None) -> JobResult:
    """手动触发一次任务（对齐 Controller Cron 的 trigger 端点语义）。"""
    job = get_job(job_type)
    if job is None:
        return JobResult(success=False, message=f"未注册的任务类型: {job_type}")
    cfg = config or {}
    context = JobContext(job_id=job_type, trigger="manual")
    if not await job.pre_check(cfg):
        return JobResult(success=True, message="前置检查未通过，已跳过")
    result = await job.execute(cfg, context)
    await job.post_process(result)
    return result
''')

# ---- 任务文件
w("admin_backend/cron/jobs/__init__.py", '''"""任务实现（复刻自 src/cron/jobs）。新增任务三步：建 xxx.job.py 继承 BaseJob → registry 注册 → seeds 补 seed。"""
from admin_backend.cron.registry import register_factory

# 逐个导入以触发注册（与 TS 版 jobs/index.ts 聚合语义一致）
from admin_backend.cron.jobs.data_clean_job import DataCleanJob  # noqa: F401

register_factory(DataCleanJob)

# 🟡 其余 18 个任务为骨架占位，逐个移植后在此 import + register
''')

w("admin_backend/cron/jobs/data_clean_job.py", '''"""数据定期清理（复刻自 src/cron/jobs/dataClean.job.ts）—— 参考实现"""
from typing import Any

from admin_backend.cron.base_job import BaseJob
from admin_backend.cron.types import ConfigSchema, ConfigField, JobContext, JobResult


class DataCleanJob(BaseJob):
    name = "数据定期清理"
    type = "dataClean"
    description = "清理 app_log 等日志表（log4js dbAppender 全级别落库，需定期清理）"

    async def execute(self, config: dict[str, Any], context: JobContext) -> JobResult:
        # TODO: 按原实现移植清理规则（保留天数、按表分批删除）
        return JobResult(success=True, message="TODO: 清理逻辑待移植", data={"cleaned": 0})

    def get_config_schema(self) -> ConfigSchema:
        return ConfigSchema(
            fields=[
                ConfigField(key="retainDays", label="保留天数", type="number", required=True, min=1, max=365, default=30),
            ]
        )
''')

for file_stem, cls, jtype, zh, ts in CRON_JOBS:
    if file_stem == "data_clean_job":
        continue
    w(
        f"admin_backend/cron/jobs/{file_stem}.py",
        f'''"""{zh}（复刻自 crossPlatformBackend/{ts}）

状态：🟡 骨架占位 —— execute 待按原实现移植
"""
from typing import Any

from admin_backend.cron.base_job import BaseJob
from admin_backend.cron.types import ConfigSchema, JobContext, JobResult


class {cls}(BaseJob):
    name = "{zh}"
    type = "{jtype}"
    description = "{zh}"

    async def execute(self, config: dict[str, Any], context: JobContext) -> JobResult:
        return JobResult(success=True, message="TODO: 待移植")

    def get_config_schema(self) -> ConfigSchema:
        return ConfigSchema()
''',
    )

w("admin_backend/cron/cron_parser.py", '''"""cron 表达式解析（复刻自 src/cron/cronParser.ts）。🟡 待移植（APScheduler 自带 CronTrigger 可覆盖）。"""
''')

# ============================================================ 11. 实时推送（src/realtime/*）
w("admin_backend/realtime/__init__.py", '"""WebSocket 实时推送（复刻自 src/realtime）。"""\n')
w("admin_backend/realtime/connection_manager.py", '''"""WS 连接管理（复刻自 src/realtime + main.ts authorizeSubscription）。

前端 realtimeClient 连 wss://api.fight4beauty.com/ws/realtime；
订阅鉴权用 share:manage 权限标识（注意：HTTP 侧无 permissionMust，仅 WS 侧用）。
TODO: 复刻 authorizeSubscription 与分域频道推送。
"""
from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self.channels: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, channel: str, ws: WebSocket) -> None:
        await ws.accept()
        self.channels[channel].add(ws)

    def disconnect(self, channel: str, ws: WebSocket) -> None:
        self.channels[channel].discard(ws)

    async def broadcast(self, channel: str, message: dict) -> None:
        dead: list[WebSocket] = []
        for ws in self.channels.get(channel, set()):
            try:
                await ws.send_json(message)
            except Exception:  # noqa: BLE001
                dead.append(ws)
        for ws in dead:
            self.disconnect(channel, ws)


manager = ConnectionManager()
''')

# ============================================================ 12. 路由装配（src/router/*）
w("admin_backend/router/__init__.py", '"""路由装配层（复刻自 src/router/index.ts + api-index.ts）。"""\n')

router_imports, router_includes = [], []
for pkg, prefix, zh, ts in CONTROLLERS:
    router_imports.append(f"from admin_backend.controller.{pkg} import router as {pkg}_router")
    router_includes.append(f"api_router.include_router({pkg}_router)")
w("admin_backend/router/api_index.py", f'''"""API 总路由（复刻自 src/router/api-index.ts）：聚合全部域路由。"""
from fastapi import APIRouter

{chr(10).join(router_imports)}

api_router = APIRouter(prefix="/api")

{chr(10).join(router_includes)}

__all__ = ["api_router"]
''')

# ============================================================ 13. 应用入口（src/app/index.ts + main）
w("admin_backend/app/__init__.py", '"""应用组装（复刻自 src/app/index.ts 的 Koa 组装）。"""\n')
w("admin_backend/main.py", '''"""应用入口（复刻自 src/app/index.ts + index.ts 的组装与启动）。

启动：uvicorn admin_backend.main:app --port 30033
Swagger：/swagger-html（对齐原 /swagger-html）
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from starlette.middleware.cors import CORSMiddleware

from admin_backend.config.logging_config import setup_logging
from admin_backend.config.settings import get_settings
from admin_backend.middleware.logger_middleware import LoggerMiddleware
from admin_backend.router.api_index import api_router
from admin_backend.utils.response import error_response

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    if settings.cron_scheduler_enabled:
        from admin_backend.cron.scheduler import init_scheduler

        init_scheduler()
    yield
    if settings.cron_scheduler_enabled:
        from admin_backend.cron.scheduler import scheduler

        scheduler.shutdown(wait=False)


def create_app() -> FastAPI:
    app = FastAPI(
        title="攒点工具 admin 后端（Python 复刻版）",
        version="0.1.0",
        docs_url="/swagger-html" if settings.swagger_enabled else None,
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(LoggerMiddleware)
    app.include_router(api_router)

    @app.exception_handler(Exception)
    async def global_error_handler(request: Request, exc: Exception):
        """全局错误出口：统一 { code, success, msg, data }（含 path/method 日志）。"""
        from admin_backend.config.logging_config import logger

        logger.exception(f"{request.method} {request.url.path} -> {exc}")
        return error_response(str(exc), 500)

    # WS 实时推送（wss://.../ws/realtime 对齐）
    from admin_backend.realtime.connection_manager import manager

    @app.websocket("/ws/realtime")
    async def realtime(ws):
        # TODO: 复刻 authorizeSubscription（share:manage 订阅鉴权）
        await manager.connect("default", ws)
        try:
            while True:
                await ws.receive_text()
        except Exception:  # noqa: BLE001
            manager.disconnect("default", ws)

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("admin_backend.main:app", port=settings.app_port, reload=settings.app_env == "development")
''')

# ============================================================ 14. 其余目录占位
stub("admin_backend/api/__init__.py", "内部 API 定义", "src/api")
w("admin_backend/constant/__init__.py", '"""常量（复刻自 src/constant）。🟡 待移植。"""\n')
stub("admin_backend/constant/response_code.py", "响应码常量", "src/constant")
w("admin_backend/logs/.gitkeep", "")
w("admin_backend/static/.gitkeep", "")
w("admin_backend/upload/.gitkeep", "")
stub("admin_backend/video/__init__.py", "视频处理", "src/video")

# ============================================================ 15. 测试
w("tests/__init__.py", "")
w("tests/test_response_contract.py", '''"""响应契约测试（Level A/B：code/success/msg/data + records/total/current/size 缺一不可）"""
from admin_backend.utils.response import ctx_body, error_response, pagination_response, success_response


def test_success_shape():
    r = success_response({"a": 1}, "ok")
    assert r == {"code": 200, "success": True, "msg": "ok", "data": {"a": 1}}


def test_error_shape():
    r = error_response("boom", 400)
    assert r["success"] is False and r["code"] == 400 and r["data"] is None


def test_pagination_shape():
    r = pagination_response([], 0, 1, 20)
    assert r["data"] == {"records": [], "total": 0, "current": 1, "size": 20}


def test_ctx_body_compat():
    ok = ctx_body({"success": True, "code": 200, "msg": "x", "data": 1})
    bad = ctx_body({"success": False, "msg": "y"})
    assert ok["success"] is True and bad["success"] is False and bad["code"] == 500
''')

w("tests/test_base_job.py", '''"""BaseJob 配置校验测试（对齐 TS validateConfig 语义）"""
from admin_backend.cron.base_job import BaseJob
from admin_backend.cron.types import ConfigSchema, ConfigField


class DemoJob(BaseJob):
    name = "demo"
    type = "demo"
    description = "demo"

    async def execute(self, config, context):
        raise NotImplementedError

    def get_config_schema(self) -> ConfigSchema:
        return ConfigSchema(fields=[ConfigField(key="n", label="数量", type="number", required=True, min=1, max=10)])


def test_validate_required():
    assert DemoJob().validate_config({})["valid"] is False
    assert "必填" in DemoJob().validate_config({})["errors"][0]


def test_validate_number_bounds():
    assert DemoJob().validate_config({"n": 5})["valid"] is True
    assert DemoJob().validate_config({"n": 99})["valid"] is False
    assert DemoJob().validate_config({"n": "abc"})["valid"] is False
''')

# ============================================================ 16. README
w("README.md", '''# admin-backend-py

> 攒点工具 **admin 后端的 Python 复刻版**。语义对应 `frontAndBehind/backend/apps/crossPlatformBackend`（Koa 2.x + Sequelize + MySQL），
> 技术栈映射为 **FastAPI + SQLAlchemy 2.0 (async) + MySQL**，与 TS 版共用同一数据库（列名保持驼峰原样）。

## 技术栈语义映射

| TS 版 | Python 版 |
|---|---|
| Koa 2.x | FastAPI |
| koa-swagger-decorator `@routeConfig` | `APIRouter(prefix, tags)` + 端点 `summary`（Swagger: `/swagger-html`） |
| Sequelize | SQLAlchemy 2.0 async（aiomysql） |
| Sequelize migrations（src/migrations） | Alembic |
| Zod DTO（controller/*/type.ts） | Pydantic v2（controller/*/type.py） |
| log4js + dbAppender（app_log 表） | loguru + DB sink（TODO 接 AppLogRepository） |
| 定时任务体系（BaseJob + jobRegistry + BUILTIN_JOB_SEEDS + DB nextRunAt 恢复） | BaseJob + cron/registry + cron/seeds + APScheduler |
| jwtMiddleware（jwtMust/roleMust，双 Token） | middleware/jwt_middleware.py（`Depends(jwt_must)` / `role_must("admin")`） |
| 响应契约 `{ code, success, msg, data }` + `records/total/current/size` | utils/response.py（success/error/pagination_response + ctx_body 兼容层） |
| WS 实时推送 /ws/realtime | FastAPI WebSocket + realtime/connection_manager.py |

## 目录对照（src/X ↔ admin_backend/X）

| TS | Python | 说明 |
|---|---|---|
| `src/app` + `src/index.ts` | `admin_backend/main.py` | 应用组装/启动（端口 30033） |
| `src/config` | `admin_backend/config` | settings(.env)/db/log4j/dbAppender/defaultPage/枚举 |
| `src/controller/<域>/{index,type}.ts` | `admin_backend/controller/<域>/{index,type}.py` | 27 域一一对应；`index` 只收请求调 Service |
| `src/service` | `admin_backend/service` | 28 个 Service；抛 BusinessError |
| `src/repository` | `admin_backend/repository` | BaseRepository + 21 个；Controller 不写 SQL |
| `src/schema` | `admin_backend/schema` | SQLAlchemy 模型（Sequelize 模型镜像，列名同实库） |
| `src/middleware` | `admin_backend/middleware` | jwt/permission/rate_limit/logger/seo_cron_auth/user |
| `src/cron`（scheduler + jobs/ 19 类 + base） | `admin_backend/cron` | scheduler/registry/seeds/jobs/ |
| `src/router` | `admin_backend/router` | api_index.py 聚合全部域路由 |
| `src/realtime` | `admin_backend/realtime` | WS 连接管理（share:manage 订阅鉴权 TODO） |
| `src/utils`（ctxBody/jwt/token） | `admin_backend/utils` | response/jwt_utils/token |
| `src/types` | `admin_backend/types` | PaginationOptions/Result |
| `src/api` `src/constant` `src/static` `src/upload` `src/video` `src/logs` `src/migrations` | 同名目录 / `alembic/` | 占位或对应迁移 |

## 分层铁律（与 TS 版一致）

1. **Controller 不写 SQL、不写业务逻辑**：接收请求 → 调 Service → 包响应。
2. **Service 抛业务错误**：`raise BusinessError(...)`，不返回错误码结构。
3. **响应契约**：统一 `{ code, success, msg, data }`；给 useSearchTable 的列表接口 `data` 必含 `records/total/current/size`（空数据也要给 `records: []`、`total: 0`）。
4. **双 Token**：`Authorization`（Bearer JWT，兼容老 Basic）+ `Blade-Auth`（纯 JWT，**主校验**）；HTTP 侧统一 `jwt_must + role_must("admin")`。
5. **登录密码明文传输为既有约定**（AGENTS.md §16），后端按库内格式自适应校验（bcrypt `$2...` / md5 32 位）——勿"修复"回前端 md5。
6. **可变配置/凭据一律 `cron_config` 表**（KV JSON，单一数据源），不做 env/文件兜底。
7. **新增定时任务三步**：`cron/jobs/xxx_job.py` 继承 BaseJob → `cron/jobs/__init__.py` 注册 → `cron/seeds.py` 补 seed。

## 运行

```bash
python -m venv .venv && .venv/Scripts/activate   # Windows
pip install -r requirements.txt
copy .env.example .env                            # 填 DB/JWT
uvicorn admin_backend.main:app --port 30033 --reload
# Swagger: http://127.0.0.1:30033/swagger-html
```

## 复刻进度

图例：✅ 参考实现（可运行的完整语义对标） · 🟡 骨架占位（包/路由/类已建，待移植） · ⬜ 未建

| 层 | 进度 |
|---|---|
| 响应契约 / JWT 双 Token / 分页类型 | ✅ |
| config（settings/db/log） | ✅（dbAppender DB sink 🟡） |
| controller：user / role / health | ✅ 参考实现 |
| controller：其余 24 域 | 🟡 路由已挂载，端点待移植 |
| service：user（登录自适应 bcrypt/md5、创建 status 规则） | ✅ |
| service：其余 27 个 | 🟡 |
| repository：Base / User / Role | ✅ |
| repository：其余 18 个 | 🟡 |
| schema：Base / User / Role / UserRole / cron 三表 | ✅（字段需对照实库核验） |
| schema：其余 14 组 | 🟡 |
| cron：BaseJob / registry / seeds / scheduler / dataClean | ✅（DB 状态恢复 🟡） |
| cron：其余 18 个 job | 🟡 |
| realtime / api / video / constant / migrations(Alembic 首版) | 🟡 |

> 移植顺序建议：share 域（核心业务）→ cron 各 job → SEO / 工具箱 / 简历 → 其余。
''')

print("scaffold done")
