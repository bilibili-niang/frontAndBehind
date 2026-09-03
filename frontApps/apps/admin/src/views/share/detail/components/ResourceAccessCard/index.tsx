import { defineComponent, PropType } from "vue";
import { Button, Card, Input, Tag } from "@pkg/ui";
import type { ShareItem } from "@/api/share";
import { formatDateTime } from "../../utils";
import "./index.scss";

export default defineComponent({
  name: "ResourceAccessCard",
  props: {
    share: { type: Object as PropType<ShareItem>, required: true },
    platformLabel: { type: String, required: true },
    statusLabel: { type: String, required: true },
    statusLevel: { type: Number, required: true },
    onCopy: { type: Function as PropType<(value: string, message: string) => void>, required: true },
    onOpen: { type: Function as PropType<(url: string) => void>, required: true },
  },
  setup(props) {
    return () => (
      <Card class="share-resource-card share-resource-card--accent-teal">
        <div class="share-resource-card__heading">
          <span>资源访问</span>
          <Tag>{props.share.extractCode ? "含提取码" : "无需提取码"}</Tag>
        </div>
        <div class="share-resource-card__url-row">
          <Input value={props.share.url} readonly aria-label="网盘链接" />
          <Button type="primary" onClick={() => props.onOpen(props.share.url)}>打开链接</Button>
          <Button onClick={() => props.onCopy(props.share.url, "已复制链接")}>复制</Button>
        </div>
        {props.share.extractCode && (
          <div class="share-resource-card__extract">
            <span>提取码</span>
            <code>{props.share.extractCode}</code>
            <Button size="small" onClick={() => props.onCopy(props.share.extractCode || "", "已复制提取码")}>复制提取码</Button>
          </div>
        )}
        <div class="share-resource-card__meta">
          <Tag>{props.platformLabel}</Tag>
          <Tag>{props.share.sourceType === "crawl" ? "自动收录" : "人工收录"}</Tag>
          <span>收录时间：{formatDateTime(props.share.createdAt)}</span>
          <span class={`share-resource-card__status share-resource-card__status--${props.statusLevel}`}>{props.statusLabel}</span>
        </div>
        {props.share.searchQuery && <p>检索词：{props.share.searchQuery}</p>}
        {props.share.source && <p>来源：{props.share.source === "search_text" ? "搜索结果文本" : "搜索结果链接"}</p>}
        {props.share.linkCheckReason && <p class="share-resource-card__reason">检测说明：{props.share.linkCheckReason}</p>}
      </Card>
    );
  },
});
