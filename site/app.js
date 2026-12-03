const tours = {
	studio: {
		image: "studio-hero.png",
		title: "32 款版式 × 10 款设计背景，点一下实时预览。",
		description: "32 款版式带真几何缩略图预览，支持字体弹层直接调字号、可视化我的配方与 5 种画布比例。",
		alt: "Joka 桌面工作室主界面：32 款版式与底部悬浮状态栏",
	},
	lookbook: {
		image: "studio-lookbook.png",
		title: "拿你的文字，同时试看 8 种海报配方。",
		description: "灵感画廊用你当前的文案动态混搭 8 款大师封面（支持一键换一批与上一批回退），点选即套用或直接复制 2× 高清图。",
		alt: "Joka 8 宫格动态灵感画廊界面",
	},
	content: {
		image: "studio-content.png",
		title: "Markdown 快捷排版，配图、署名与二维码按需展开。",
		description: "支持一键润色、点句划重点、双语对照与电影字幕配图，常用输入之外保持界面克制。",
		alt: "Joka 内容面板与 Markdown 排版工具栏",
	},
	typography: {
		image: "studio-typography.png",
		title: "字号、行高、留白与出版级中文排版细节。",
		description: "首字下沉、盘古之白、连续标点挤压、长文自动分页与 2× PNG/WebP 导出全部内置。",
		alt: "Joka 精细排版参数面板",
	},
};

const tabs = [...document.querySelectorAll("[data-tour]")];
const image = document.querySelector("#tour-image");
const title = document.querySelector("#tour-title");
const description = document.querySelector("#tour-description");
const panel = document.querySelector("#tour-panel");

function selectTour(tab) {
	const tour = tours[tab.dataset.tour];
	if (!tour) return;
	for (const item of tabs) {
		const selected = item === tab;
		item.setAttribute("aria-selected", String(selected));
		item.tabIndex = selected ? 0 : -1;
	}
	image.src = `/assets/${tour.image}`;
	image.alt = tour.alt;
	title.textContent = tour.title;
	description.textContent = tour.description;
	panel.setAttribute("aria-labelledby", tab.id);
}

for (const [index, tab] of tabs.entries()) {
	tab.addEventListener("click", () => selectTour(tab));
	tab.addEventListener("keydown", (event) => {
		let next;
		if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
		if (event.key === "ArrowLeft")
			next = (index + tabs.length - 1) % tabs.length;
		if (event.key === "Home") next = 0;
		if (event.key === "End") next = tabs.length - 1;
		if (next === undefined) return;
		event.preventDefault();
		selectTour(tabs[next]);
		tabs[next].focus();
	});
}

const supportDialog = document.querySelector("#support-dialog");
const supportTitle = document.querySelector("#support-title");
const supportImage = document.querySelector("#support-image");
const supportDescription = document.querySelector("#support-description");
for (const button of document.querySelectorAll("[data-modal]")) {
	button.addEventListener("click", () => {
		const reward = button.dataset.modal === "reward";
		supportTitle.textContent = reward
			? "打赏支持"
			: "关注向阳乔木";
		supportImage.src = reward
			? "/assets/reward-qr.png"
			: "/assets/follow-qr.jpg";
		supportImage.alt = reward
			? "向阳乔木打赏二维码"
			: "向阳乔木推荐看公众号二维码";
		supportDescription.textContent = reward
			? "自愿支持，感谢你让开源创作继续。"
			: "微信公众号「向阳乔木推荐看」";
		supportDialog.showModal();
	});
}

document.querySelector("#enlarge-screenshot").addEventListener("click", () => {
	const large = document.querySelector("#large-screenshot");
	large.src = image.src;
	large.alt = image.alt;
	document.querySelector("#image-dialog").showModal();
});
for (const dialog of document.querySelectorAll("dialog")) {
	dialog
		.querySelector("[data-close-dialog]")
		.addEventListener("click", () => dialog.close());
	dialog.addEventListener("click", (event) => {
		if (event.target !== dialog) return;
		const rect = dialog.getBoundingClientRect();
		if (
			event.clientX < rect.left ||
			event.clientX > rect.right ||
			event.clientY < rect.top ||
			event.clientY > rect.bottom
		) {
			dialog.close();
		}
	});
}

document.querySelector("#copy-agent").addEventListener("click", async () => {
	const prompt = document.querySelector("#agent-prompt");
	const status = document.querySelector("#copy-status");
	try {
		await navigator.clipboard.writeText(prompt.textContent.trim());
		status.textContent = "已复制，粘贴给你的 Agent 即可。";
	} catch {
		const selection = window.getSelection();
		const range = document.createRange();
		range.selectNodeContents(prompt);
		selection.removeAllRanges();
		selection.addRange(range);
		status.textContent = "浏览器未允许自动复制，提示词已选中，请手动复制。";
	}
});

const presetCard = document.querySelector(".preset-card");
if (
	presetCard &&
	"IntersectionObserver" in window &&
	!matchMedia("(prefers-reduced-motion: reduce)").matches
) {
	const steps = [...presetCard.querySelectorAll(".preset-steps li")];
	presetCard.classList.add("is-armed");
	const observer = new IntersectionObserver(
		(entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			observer.disconnect();
			steps.forEach((step, index) => {
				setTimeout(() => step.classList.add("is-done"), 200 + index * 220);
			});
			setTimeout(
				() => presetCard.classList.add("is-complete"),
				200 + steps.length * 220,
			);
		},
		{ threshold: 0.35 },
	);
	observer.observe(presetCard);
}

const header = document.querySelector(".site-header");
const updateHeader = () =>
	header.classList.toggle("is-scrolled", window.scrollY > 8);
updateHeader();
window.addEventListener("scroll", updateHeader, { passive: true });

if (
	"IntersectionObserver" in window &&
	!matchMedia("(prefers-reduced-motion: reduce)").matches
) {
	const revealObserver = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				entry.target.classList.add("is-visible");
				revealObserver.unobserve(entry.target);
			}
		},
		{ rootMargin: "0px 0px -8% 0px" },
	);
	for (const element of document.querySelectorAll(
		"main section:not(.hero) .section-heading, .story-copy, .auto-copy, .story-media, .cut-demo, .preset-card, .tour-panel, .capability-grid article, .local-details article, .install-steps, .agent-card",
	)) {
		if (element.getBoundingClientRect().top < window.innerHeight) continue;
		element.classList.add("reveal");
		revealObserver.observe(element);
	}
}

if ("serviceWorker" in navigator && location.protocol === "https:") {
	navigator.serviceWorker.register("/sw.js").catch(() => {});
}
