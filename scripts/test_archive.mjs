// 存档逻辑的 Node 冒烟测试：localStorage 用内存实现，DOM 用最小桩。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const fakeEl = () => ({
  style: {},
  classList: { add() {}, remove() {}, toggle() {} },
  addEventListener() {},
  appendChild() {},
  remove() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  setAttribute() {},
  getAttribute: () => null,
  innerHTML: "",
  textContent: "",
});
globalThis.document = {
  readyState: "complete",
  querySelector: () => null,
  getElementById: () => null,
  createElement: () => fakeEl(),
  addEventListener() {},
  head: { appendChild() {} },
  body: { appendChild() {} },
};

eval(fs.readFileSync(path.join(root, "web", "archive.js"), "utf8"));

const A = globalThis.PortraitArchive;
A.saveAnalyze({ title: "测试手记", summary: "摘要", narrative: "正文内容", people: [], tags: [] });
A.saveBody({ title: "测试身形", summary: "", sections: [{ heading: "整体", text: "内容" }], chars: 10, mode: "editorial" });

const list = await A.list();
console.log("条数:", list.length, "| 标题:", list.map((x) => x.title));
A.remove(list[0].id);
console.log("删除后:", (await A.list()).length);
await A.clear();
console.log("清空后:", (await A.list()).length);
console.log("localStorage 键:", [...store.keys()]);
