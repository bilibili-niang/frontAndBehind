use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use colored::Colorize;
use humansize::{format_size, DECIMAL};
use clap::Parser;

/// 文件扫描速度测试工具
#[derive(Parser, Debug)]
#[command(author, version, about, long_about = None)]
struct Args {
    /// 要扫描的目录路径
    #[arg(short, long, default_value = ".")]
    target: String,

    /// 扫描方法: walkdir / ignore / both
    #[arg(short, long, default_value = "both")]
    method: String,

    /// 是否显示每个文件的详细信息
    #[arg(short, long, default_value = "false")]
    verbose: bool,

    /// 忽略隐藏文件/目录
    #[arg(short, long, default_value = "true")]
    ignore_hidden: bool,
}

/// 扫描结果统计
#[derive(Debug, Default)]
struct ScanResult {
    file_count: u64,
    total_size: u64,
    dir_count: u64,
    duration: Duration,
    extensions: std::collections::HashMap<String, (u64, u64)>, // ext → (count, size)
    largest_file: (PathBuf, u64),
    deepest_path: (PathBuf, usize),
}

impl ScanResult {
    fn new() -> Self {
        Self {
            largest_file: (PathBuf::new(), 0),
            deepest_path: (PathBuf::new(), 0),
            ..Default::default()
        }
    }

    fn files_per_sec(&self) -> f64 {
        let secs = self.duration.as_secs_f64();
        if secs > 0.0 { self.file_count as f64 / secs } else { 0.0 }
    }

    fn mb_per_sec(&self) -> f64 {
        let secs = self.duration.as_secs_f64();
        if secs > 0.0 { (self.total_size as f64 / 1024.0 / 1024.0) / secs } else { 0.0 }
    }

    fn print_report(&self, method: &str) {
        println!("\n{}", "═".repeat(60).bright_cyan());
        println!("{:^60}", format!("扫描结果 [{}]", method).bright_cyan().bold());
        println!("{}", "═".repeat(60).bright_cyan());

        println!("  {} {}", "文件总数:".bright_yellow(), format!("{} 个", self.file_count).bright_white());
        println!("  {} {}", "目录总数:".bright_yellow(), format!("{} 个", self.dir_count).bright_white());
        println!("  {} {}", "数据总量:".bright_yellow(), format_size(self.total_size, DECIMAL).bright_green());
        println!("  {} {}", "耗时:".bright_yellow(), format_duration(self.duration).bright_magenta());
        println!("  {} {}", "扫描速度:".bright_yellow(), format!("{:.0} 文件/秒", self.files_per_sec()).bright_green());
        println!("  {} {}", "吞吐量:".bright_yellow(), format!("{:.2} MB/秒", self.mb_per_sec()).bright_green());

        if !self.largest_file.0.as_os_str().is_empty() {
            println!("  {} {}", "最大文件:".bright_yellow(), format!("{} ({})",
                self.largest_file.0.display(),
                format_size(self.largest_file.1, DECIMAL)
            ).bright_white());
        }

        if !self.deepest_path.0.as_os_str().is_empty() {
            println!("  {} {}", "最深目录:".bright_yellow(), format!("{} ({} 层)",
                self.deepest_path.0.display(),
                self.deepest_path.1
            ).bright_white());
        }

        // 文件类型分布 Top 10
        if !self.extensions.is_empty() {
            println!("\n  {} {}", "文件类型分布 (Top 10):".bright_cyan().bold(), "─".repeat(30));
            let mut ext_vec: Vec<_> = self.extensions.iter().collect();
            ext_vec.sort_by(|a, b| b.1 .0.cmp(&a.1 .0));

            for (i, (ext, (count, size))) in ext_vec.iter().take(10).enumerate() {
                let bar_len = (*count as f64 / self.file_count as f64 * 30.0) as usize;
                let bar = "█".repeat(bar_len);
                println!("  {:>3}. {:>8} {}  {} ({})",
                    i + 1,
                    format!("{} 个", count).bright_white(),
                    bar.bright_green(),
                    ext.bright_yellow(),
                    format_size(*size, DECIMAL).dimmed()
                );
            }
        }

        println!("{}", "═".repeat(60).bright_cyan());
    }
}

/// 使用 walkdir 扫描（传统方式）
fn scan_with_walkdir(target: &Path, _ignore_hidden: bool) -> ScanResult {
    let mut result = ScanResult::new();
    let start = Instant::now();

    let mut builder = walkdir::WalkDir::new(target);
    builder = builder
        .follow_links(false)
        .sort_by_file_name()
        .min_depth(0);

    for entry in builder.into_iter() {
        // 跳过隐藏文件/目录
        if let Ok(ref e) = entry {
            if let Some(name) = e.file_name().to_str() {
                if name.starts_with('.') {
                    continue;
                }
            }
        }

        match entry {
            Ok(entry) => {
                let path = entry.path();
                let depth = path.components().count();

                if path.is_dir() {
                    result.dir_count += 1;
                    if depth > result.deepest_path.1 {
                        result.deepest_path = (path.to_path_buf(), depth);
                    }
                } else if path.is_file() {
                    result.file_count += 1;

                    if let Ok(metadata) = entry.metadata() {
                        let size = metadata.len();
                        result.total_size += size;

                        // 记录最大文件
                        if size > result.largest_file.1 {
                            result.largest_file = (path.to_path_buf(), size);
                        }

                        // 记录深度
                        if depth > result.deepest_path.1 {
                            result.deepest_path = (path.to_path_buf(), depth);
                        }

                        // 统计扩展名
                        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                            let entry = result.extensions.entry(ext.to_lowercase()).or_insert((0, 0));
                            entry.0 += 1;
                            entry.1 += size;
                        }
                    }
                }
            }
            Err(e) => {
                eprintln!("{} {}", "[skip]".bright_red().dimmed(), e);
            }
        }
    }

    result.duration = start.elapsed();
    result
}

/// 使用 ignore 库扫描（ripgrep 同款，更快）
fn scan_with_ignore(target: &Path, _ignore_hidden: bool) -> ScanResult {
    let mut result = ScanResult::new();
    let start = Instant::now();

    let mut builder = ignore::WalkBuilder::new(target);
    builder.follow_links(false);
    builder.sort_by_file_path(|a, b| a.cmp(b));

    // 关闭标准过滤，与 walkdir 公平对比（全量扫描）
    builder.standard_filters(false);

    let walker = builder.build();

    for entry in walker {
        match entry {
            Ok(entry) => {
                let path = entry.path();
                let depth = path.components().count();
                let file_type = entry.file_type();

                if file_type.map_or(false, |ft| ft.is_dir()) {
                    result.dir_count += 1;
                    if depth > result.deepest_path.1 {
                        result.deepest_path = (path.to_path_buf(), depth);
                    }
                } else if file_type.map_or(false, |ft| ft.is_file()) {
                    result.file_count += 1;

                    if let Ok(metadata) = entry.metadata() {
                        let size = metadata.len();
                        result.total_size += size;

                        if size > result.largest_file.1 {
                            result.largest_file = (path.to_path_buf(), size);
                        }

                        if depth > result.deepest_path.1 {
                            result.deepest_path = (path.to_path_buf(), depth);
                        }

                        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                            let entry = result.extensions.entry(ext.to_lowercase()).or_insert((0, 0));
                            entry.0 += 1;
                            entry.1 += size;
                        }
                    }
                }
            }
            Err(e) => {
                eprintln!("{} {}", "[skip]".bright_red().dimmed(), e);
            }
        }
    }

    result.duration = start.elapsed();
    result
}

fn format_duration(d: Duration) -> String {
    let total_secs = d.as_secs_f64();
    if total_secs < 1.0 {
        format!("{:.0} ms", total_secs * 1000.0)
    } else if total_secs < 60.0 {
        format!("{:.2} 秒", total_secs)
    } else {
        let mins = total_secs as u64 / 60;
        let secs = total_secs % 60.0;
        format!("{} 分 {:.1} 秒", mins, secs)
    }
}

fn main() {
    let args = Args::parse();
    let target = Path::new(&args.target);

    if !target.exists() {
        eprintln!("{} 路径不存在: {}", "[error]".bright_red().bold(), target.display());
        std::process::exit(1);
    }

    println!("\n{}", "═".repeat(60).bright_blue());
    println!("{:^60}", "🔍 Rust 文件扫描速度测试".bright_blue().bold());
    println!("{}", "═".repeat(60).bright_blue());
    println!("  目标目录: {}", target.canonicalize().unwrap_or(target.to_path_buf()).display().to_string().bright_white());
    println!("  忽略隐藏: {}", if args.ignore_hidden { "是" } else { "否" }.bright_white());
    println!("  扫描方法: {}", args.method.bright_white());
    println!("{}", "═".repeat(60).bright_blue());

    match args.method.as_str() {
        "walkdir" => {
            let result = scan_with_walkdir(target, args.ignore_hidden);
            result.print_report("walkdir");
        }
        "ignore" => {
            let result = scan_with_ignore(target, args.ignore_hidden);
            result.print_report("ignore (ripgrep)");
        }
        "both" => {
            println!("\n{}", "[1/2] 使用 walkdir 扫描...".bright_cyan());
            let r1 = scan_with_walkdir(target, args.ignore_hidden);
            r1.print_report("walkdir");

            println!("\n{}", "[2/2] 使用 ignore 扫描...".bright_cyan());
            let r2 = scan_with_ignore(target, args.ignore_hidden);
            r2.print_report("ignore (ripgrep)");

            // 对比
            println!("\n{}", "═".repeat(60).bright_yellow());
            println!("{:^60}", "📊 速度对比".bright_yellow().bold());
            println!("{}", "═".repeat(60).bright_yellow());

            let r1_speed = r1.files_per_sec();
            let r2_speed = r2.files_per_sec();
            let ratio = if r1_speed > 0.0 { r2_speed / r1_speed } else { 0.0 };

            println!("  walkdir:  {:>8.0} 文件/秒  {:>8.2} MB/秒 耗时 {:>8}",
                r1_speed, r1.mb_per_sec(),
                format_duration(r1.duration).bright_white());
            println!("  ignore:   {:>8.0} 文件/秒  {:>8.2} MB/秒 耗时 {:>8}",
                r2_speed, r2.mb_per_sec(),
                format_duration(r2.duration).bright_white());

            if ratio > 1.0 {
                println!("\n  {} ignore 比 walkdir 快 {:.1}x",
                    "🏆".bright_yellow(), ratio);
            } else if ratio > 0.0 {
                println!("\n  {} walkdir 比 ignore 快 {:.1}x",
                    "🏆".bright_yellow(), 1.0 / ratio);
            } else {
                println!("\n  {} 两者速度相当", "🤝".bright_cyan());
            }

            println!("{}", "═".repeat(60).bright_yellow());
        }
        _ => {
            eprintln!("{} 未知方法: {}", "[error]".bright_red().bold(), args.method);
            std::process::exit(1);
        }
    }
}
