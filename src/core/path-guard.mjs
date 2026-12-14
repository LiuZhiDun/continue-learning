// 工具路径参数守卫：Windows 宿主没有 "/" 根目录，POSIX 绝对路径会被解析到当前盘符根目录，
// 导致导出/导入/绑定悄悄落错位置。这里显式拒绝，避免用户看到「成功」却写到了别处。
import { ClError, ERROR_CODES } from "../contracts.mjs";

/**
 * 校验工具路径参数（仅拦截 Windows 宿主上的 POSIX 绝对路径）。
 * @param {string} name 参数名（dir / source / path）
 * @param {unknown} value 用户传入的路径值
 * @param {{ platform?: string }} [options]
 * @returns {unknown}
 */
export function assertHostPathArg(name, value, options = {}) {
  const platform = options.platform ?? process.platform;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (platform === "win32" && trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    throw new ClError(
      ERROR_CODES.VALIDATE,
      `${name} 传入了 POSIX 绝对路径「${trimmed}」：当前宿主是 Windows，没有 / 根目录，这个路径会被解析到当前盘符根目录（如 C:\\home\\...），结果会写到错误位置。为什么：工具在 Windows 宿主上按 Windows 路径规则解析。怎么办：改用 \\wsl.localhost\\<发行版>\\... 这类 UNC 路径、带盘符的路径（如 D:\\notes\\learning）或工作区相对路径。`,
    );
  }
  return value;
}
