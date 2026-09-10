import { createHotContext as __vite__createHotContext } from "/pkg-admin/@vite/client";import.meta.hot = __vite__createHotContext("/src/views/admin/share/list/index.tsx");/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent, onBeforeUnmount, ref, createVNode as _createVNode, Fragment as _Fragment, createTextVNode as _createTextVNode } from "/pkg-admin/node_modules/.vite/deps/vue.js?v=e6b930e0";
import { Button, Tag, message } from "/pkg-admin/@fs/R:/frontAndBehind/frontApps/packages/ui/src/lib.ts?t=1788625647001";
import { useModal, useSearchTable, useTableAction } from "/pkg-admin/@fs/R:/frontAndBehind/frontApps/packages/core/lib.ts?t=1788625647001";
import { useShareStore } from "/pkg-admin/src/store/share.ts?t=1788627888542";
import { realtimeClient } from "/pkg-admin/src/services/realtimeClient.ts";
import { adminGetShareDetail, adminRemoveShare, adminRestoreShare, adminLinkCheck, adminTmdbEnrichByIds } from "/pkg-admin/src/api/share/index.ts?t=1788627888542";
import { useCopy } from "/pkg-admin/src/composables/useCopy.ts?t=1788625647001";
import { SHARE_STATUS, LINK_STATUS, SHARE_SOURCE_TYPE, SHARE_STATUS_TAG_LABEL, LINK_STATUS_TAG_LABEL, SOURCE_TYPE_TAG_LABEL, PLATFORM_LABELS } from "/pkg-admin/src/constants/share.ts";
import ShareDetailModal from "/pkg-admin/src/views/admin/share/list/components/ShareDetailModal/index.tsx?t=1788625647001";
import "/pkg-admin/src/views/admin/share/list/index.scss?t=1788627665610";
export const routeMeta = {
  title: '分享管理',
  icon: 'List',
  order: 1,
  requiresAuth: true,
  permission: 'share:manage'
};
const __default__ = defineComponent({
  name: 'AdminShareList',
  setup() {
    const store = useShareStore();
    const {
      copy
    } = useCopy();
    const handleRemove = async record => {
      await adminRemoveShare(record.id);
      refresh();
    };
    const handleRestore = async record => {
      await adminRestoreShare(record.id);
      refresh();
    };
    const handleViewDetail = async record => {
      try {
        const res = await adminGetShareDetail(record.id);
        if (!res?.isSuccess()) {
          message.error('获取详情失败');
          return;
        }
        const detail = res.getData();
        if (!detail) {
          message.error('获取详情失败');
          return;
        }
        let modal = null;
        modal = useModal({
          title: '资源详情',
          width: 760,
          rootClassName: 'admin-share-detail-modal',
          content: () => _createVNode(ShareDetailModal, {
            "detail": detail,
            "categories": store.categories
          }, null),
          actions: () => _createVNode(_Fragment, null, [detail.url && _createVNode(Button, {
            "type": "primary",
            "onClick": () => window.open(detail.url, '_blank', 'noopener')
          }, {
            default: () => [_createTextVNode("\u6253\u5F00\u7F51\u76D8\u94FE\u63A5")]
          }), detail.url && _createVNode(Button, {
            "onClick": () => copy(detail.url)
          }, {
            default: () => [_createTextVNode("\u590D\u5236\u94FE\u63A5")]
          }), _createVNode(Button, {
            "onClick": () => {
              modal?.close?.();
              handleLinkCheck(record);
            }
          }, {
            default: () => [_createTextVNode("\u68C0\u6D4B\u6B64\u94FE\u63A5")]
          }), _createVNode(Button, {
            "onClick": () => modal?.close?.()
          }, {
            default: () => [_createTextVNode("\u5173\u95ED")]
          })])
        });
      } catch {
        message.error('获取详情失败');
      }
    };
    const LINK_CHECK_MSG_KEY = 'admin-share-link-check';
    let linkCheckActive = false;
    let linkCheckUnsubs = [];
    let linkCheckTimeoutTimer = null;
    const teardownLinkCheck = closeToast => {
      linkCheckUnsubs.forEach(unsub => unsub());
      linkCheckUnsubs = [];
      if (linkCheckTimeoutTimer) clearTimeout(linkCheckTimeoutTimer);
      linkCheckTimeoutTimer = null;
      if (closeToast) message.destroy(LINK_CHECK_MSG_KEY);
      linkCheckActive = false;
    };

    // 离开页面时退订；服务端任务继续跑完并写库，结果在列表里可见
    onBeforeUnmount(() => teardownLinkCheck(true));

    /**
     * 触发链接检测（单条/批量共用）：HTTP 只换回 jobId 并立即返回，
     * 逐条进度经 WS 推送（share:link-check:{jobId}:progress/finished）
     */
    const startLinkCheck = async params => {
      if (linkCheckActive) {
        message.warning('已有链接检测任务进行中，请等待完成');
        return;
      }
      linkCheckActive = true;
      try {
        const res = await adminLinkCheck(params);
        const start = res?.getData();
        if (!start?.jobId) {
          message.info('没有待检测的链接');
          linkCheckActive = false;
          return;
        }
        message.loading({
          key: LINK_CHECK_MSG_KEY,
          content: `链接检测中 0/${start.total}…`,
          duration: 0
        });
        // 安全超时：事件总线无重放，WS 断线期间的事件会丢失；超时则解除占用，
        // 服务端任务继续跑完并写库，结果稍后刷新列表可见
        linkCheckTimeoutTimer = setTimeout(() => {
          teardownLinkCheck(true);
          message.info('检测耗时较长，已转入后台继续执行，结果请稍后刷新列表查看');
        }, start.total * 15_000 + 30_000);
        linkCheckUnsubs = [realtimeClient.subscribe(`share:link-check:${start.jobId}:progress`, event => {
          const p = event.data;
          message.loading({
            key: LINK_CHECK_MSG_KEY,
            content: `链接检测中 ${p.current}/${p.total}（有效 ${p.summary.valid} / 失效 ${p.summary.invalid} / 异常 ${p.summary.error}）…`,
            duration: 0
          });
        }), realtimeClient.subscribe(`share:link-check:${start.jobId}:finished`, event => {
          const s = event.data;
          teardownLinkCheck(false);
          message.success({
            key: LINK_CHECK_MSG_KEY,
            content: `检测完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${s.total} 条`,
            duration: 5
          });
          refresh();
        })];
      } catch (err) {
        message.error(err?.message || '触发检测失败');
        linkCheckActive = false;
      }
    };
    const handleLinkCheck = record => startLinkCheck({
      ids: [record.id]
    });
    const handleBatchLinkCheck = () => startLinkCheck({
      scope: 'pending',
      limit: 20
    });

    // ========== 多选批量操作 ==========
    // SearchTable 的 rowSelection prop 声明为 Object 且 JSX spread 不解包 ref：
    // selectedRowKeys 传 ref 本体（vue 的响应式转换在 antd 内部 toRaw 读取时生效）不可靠，
    // 这里传普通对象包裹 ref（antd-vue 内部对 selectedRowKeys 支持 Ref），
    // onChange 手动同步回 ref，toolbar 计数随之响应更新
    const selectedRowKeys = ref([]);
    const rowSelection = {
      selectedRowKeys: selectedRowKeys,
      onChange: keys => {
        selectedRowKeys.value = keys.map(String);
      }
    };
    const clearSelection = () => {
      selectedRowKeys.value = [];
    };
    const handleCheckSelected = () => {
      const ids = selectedRowKeys.value;
      if (!ids.length) return;
      if (ids.length > 50) {
        message.warning(`单次最多检测 50 条，当前已选 ${ids.length} 条，请减少选中数量`);
        return;
      }
      startLinkCheck({
        ids,
        limit: ids.length
      });
    };
    // ========== TMDB 批量匹配（异步任务 + WS 进度，镜像链接检测模式） ==========
    const TMDB_ENRICH_MSG_KEY = 'admin-share-tmdb-enrich';
    let tmdbEnrichActive = false;
    let tmdbEnrichUnsubs = [];
    let tmdbEnrichTimeoutTimer = null;
    const teardownTmdbEnrich = closeToast => {
      tmdbEnrichUnsubs.forEach(unsub => unsub());
      tmdbEnrichUnsubs = [];
      if (tmdbEnrichTimeoutTimer) clearTimeout(tmdbEnrichTimeoutTimer);
      tmdbEnrichTimeoutTimer = null;
      if (closeToast) message.destroy(TMDB_ENRICH_MSG_KEY);
      tmdbEnrichActive = false;
    };
    onBeforeUnmount(() => teardownTmdbEnrich(true));
    const handleBatchTmdbEnrich = async ids => {
      if (tmdbEnrichActive) {
        message.warning('已有 TMDB 匹配任务进行中，请等待完成');
        return;
      }
      let modal = null;
      modal = useModal({
        title: '批量匹配 TMDB',
        width: 420,
        content: () => _createVNode("div", {
          "class": "admin-share-enrich-confirm"
        }, [_createTextVNode("\u5C06\u5BF9\u9009\u4E2D\u7684 "), _createVNode("b", null, [ids.length]), _createTextVNode(" \u6761\u8D44\u6E90\u91CD\u65B0\u6267\u884C\uFF1A"), _createVNode("br", null, null), _createTextVNode("1. \u63A2\u6D4B\u7F51\u76D8\u5206\u4EAB\u7684\u771F\u5B9E\u6807\u9898/\u6587\u4EF6\u6811"), _createVNode("br", null, null), _createTextVNode("2. \u7528\u771F\u5B9E\u6807\u9898\u5339\u914D TMDB \u5B98\u65B9\u6761\u76EE\u5E76\u8986\u76D6\u73B0\u6709\u5143\u6570\u636E"), _createVNode("br", null, null), _createVNode("span", {
          "class": "admin-share-enrich-confirm__warn"
        }, [_createTextVNode("\u6CE8\u610F\uFF1A\u5DF2\u6B63\u786E\u5339\u914D\u7684\u8BB0\u5F55\u4E5F\u4F1A\u88AB\u91CD\u65B0\u5339\u914D\u8986\u76D6\u3002")])]),
        actions: () => _createVNode(_Fragment, null, [_createVNode(Button, {
          "type": "primary",
          "onClick": async () => {
            modal?.close?.();
            tmdbEnrichActive = true;
            try {
              const res = await adminTmdbEnrichByIds(ids);
              const start = res?.getData();
              if (!start?.jobId) {
                message.info('没有可匹配的记录');
                tmdbEnrichActive = false;
                return;
              }
              message.loading({
                key: TMDB_ENRICH_MSG_KEY,
                content: `TMDB 匹配中 0/${start.total}…`,
                duration: 0
              });
              tmdbEnrichTimeoutTimer = setTimeout(() => {
                teardownTmdbEnrich(true);
                message.info('匹配耗时较长，已转入后台继续执行，结果请稍后刷新列表查看');
              }, start.total * 20_000 + 60_000);
              tmdbEnrichUnsubs = [realtimeClient.subscribe(`share:tmdb-enrich:${start.jobId}:progress`, event => {
                const p = event.data;
                message.loading({
                  key: TMDB_ENRICH_MSG_KEY,
                  content: `TMDB 匹配中 ${p.current}/${p.total}（成功 ${p.summary.enriched} / 未匹配 ${p.summary.notFound} / 失败 ${p.summary.failed}）…`,
                  duration: 0
                });
              }), realtimeClient.subscribe(`share:tmdb-enrich:${start.jobId}:finished`, event => {
                const s = event.data;
                teardownTmdbEnrich(false);
                message.success({
                  key: TMDB_ENRICH_MSG_KEY,
                  content: `TMDB 匹配完成：成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}，共 ${s.total} 条`,
                  duration: 5
                });
                refresh();
              })];
            } catch (err) {
              message.error(err?.message || '触发 TMDB 匹配失败');
              tmdbEnrichActive = false;
            }
          }
        }, {
          default: () => [_createTextVNode("\u5F00\u59CB\u5339\u914D")]
        }), _createVNode(Button, {
          "onClick": () => modal?.close?.()
        }, {
          default: () => [_createTextVNode("\u53D6\u6D88")]
        })])
      });
    };
    const handleEnrichSelected = () => {
      const ids = selectedRowKeys.value;
      if (!ids.length) return;
      if (ids.length > 100) {
        message.warning(`单次最多匹配 100 条，当前已选 ${ids.length} 条，请减少选中数量`);
        return;
      }
      handleBatchTmdbEnrich(ids);
    };

    // toolbar 用函数式插槽（渲染时才求值，选中计数随 ref 响应更新）；
    // rowSelection 传普通对象，selectedRowKeys 引用外部 ref（antd-vue 内部兼容 Ref 读取）
    const renderToolbar = () => _createVNode("div", {
      "class": "admin-share-batch-bar"
    }, [_createVNode(Button, {
      "onClick": handleBatchLinkCheck
    }, {
      default: () => [_createTextVNode("\u6279\u91CF\u68C0\u6D4B\u94FE\u63A5")]
    }), selectedRowKeys.value.length > 0 && _createVNode("span", {
      "class": "admin-share-batch-bar__selection"
    }, [_createVNode("span", {
      "class": "admin-share-batch-bar__count"
    }, [_createTextVNode("\u5DF2\u9009 "), selectedRowKeys.value.length, _createTextVNode(" \u6761")]), _createVNode(Button, {
      "type": "primary",
      "disabled": linkCheckActive,
      "onClick": handleCheckSelected
    }, {
      default: () => [_createTextVNode("\u68C0\u6D4B\u94FE\u63A5")]
    }), _createVNode(Button, {
      "type": "primary",
      "ghost": true,
      "disabled": tmdbEnrichActive,
      "onClick": handleEnrichSelected
    }, {
      default: () => [_createTextVNode("\u5339\u914D TMDB")]
    }), _createVNode(Button, {
      "type": "text",
      "onClick": clearSelection
    }, {
      default: () => [_createTextVNode("\u53D6\u6D88\u9009\u62E9")]
    })])]);

    // toolbar 用渲染函数插槽（每次渲染求值 → 选中计数/按钮禁用态随 ref 响应更新）；
    // useSearchTable 只把第二参 slots 透传给 SearchTable，_Table 函数组件不吃 v-slots
    const {
      Table,
      refresh
    } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/api/admin/share/list',
      rowSelection,
      filter: {
        list: [{
          key: 'keyword',
          label: '标题',
          type: 'input',
          fixed: true,
          flex: 4,
          minWidth: 220
        }, {
          key: 'platform',
          label: '平台',
          type: 'select',
          autoSearchOnChange: true,
          fixed: true,
          flex: 2,
          minWidth: 150,
          config: {
            options: [{
              value: 'ALIYUN',
              label: '阿里云盘'
            }, {
              value: 'QUARK',
              label: '夸克'
            }, {
              value: 'BAIDU',
              label: '百度网盘'
            }, {
              value: 'XUNLEI',
              label: '迅雷'
            }, {
              value: 'OTHER',
              label: '其他'
            }]
          }
        }, {
          key: 'status',
          label: '状态',
          type: 'select',
          autoSearchOnChange: true,
          fixed: true,
          flex: 2,
          minWidth: 150,
          config: {
            options: [{
              value: SHARE_STATUS.ONLINE,
              label: '上架'
            }, {
              value: SHARE_STATUS.OFFLINE,
              label: '已下架'
            }, {
              value: SHARE_STATUS.DELETED,
              label: '已删除'
            }]
          }
        }, {
          key: 'linkStatus',
          label: '链接状态',
          type: 'select',
          autoSearchOnChange: true,
          fixed: true,
          flex: 2,
          minWidth: 150,
          config: {
            options: [{
              value: LINK_STATUS.UNCHECKED,
              label: '未检测'
            }, {
              value: LINK_STATUS.VALID,
              label: '有效'
            }, {
              value: LINK_STATUS.INVALID,
              label: '失效'
            }, {
              value: LINK_STATUS.ERROR,
              label: '异常'
            }]
          }
        }, {
          key: 'sourceType',
          label: '来源类型',
          type: 'select',
          autoSearchOnChange: true,
          fixed: true,
          flex: 2,
          minWidth: 150,
          config: {
            options: [{
              value: 'all',
              label: '全部'
            }, {
              value: SHARE_SOURCE_TYPE.MANUAL,
              label: '手动发布'
            }, {
              value: SHARE_SOURCE_TYPE.CRAWL,
              label: '网盘爬取'
            }]
          }
        }]
      },
      onInterceptRequest: params => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword,
        platform: params.platform || undefined,
        status: params.status !== undefined && params.status !== null && params.status !== '' ? Number(params.status) : undefined,
        linkStatus: params.linkStatus !== undefined && params.linkStatus !== null && params.linkStatus !== '' ? Number(params.linkStatus) : undefined,
        sourceType: params.sourceType || undefined
      }),
      table: {
        columns: [{
          dataIndex: 'title',
          title: '标题',
          minWidth: 200
        }, {
          dataIndex: 'platform',
          title: '平台',
          width: 100,
          customRender: ({
            text
          }) => _createVNode(Tag, {
            "color": "blue"
          }, {
            default: () => [PLATFORM_LABELS[text] || text || '-']
          })
        }, {
          dataIndex: 'categoryId',
          title: '分类',
          width: 100,
          customRender: ({
            text
          }) => store.categories.find(c => c.id === text)?.name || '-'
        }, {
          dataIndex: 'sourceType',
          title: '来源',
          width: 80,
          customRender: ({
            text
          }) => {
            const conf = SOURCE_TYPE_TAG_LABEL[text] || {
              label: text || '-',
              color: 'default'
            };
            return _createVNode(Tag, {
              "color": conf.color
            }, {
              default: () => [conf.label]
            });
          }
        }, {
          dataIndex: 'viewCount',
          title: '浏览',
          width: 80
        }, {
          dataIndex: 'status',
          title: '状态',
          width: 100,
          customRender: ({
            text
          }) => {
            const conf = SHARE_STATUS_TAG_LABEL[text];
            return conf ? _createVNode(Tag, {
              "color": conf.color
            }, {
              default: () => [conf.label]
            }) : '-';
          }
        }, {
          dataIndex: 'linkStatus',
          title: '链接状态',
          width: 100,
          customRender: ({
            text
          }) => {
            const conf = LINK_STATUS_TAG_LABEL[text];
            return conf ? _createVNode(Tag, {
              "color": conf.color
            }, {
              default: () => [conf.label]
            }) : '-';
          }
        }, {
          dataIndex: 'createdAt',
          title: '发布时间',
          width: 160,
          customRender: ({
            text
          }) => new Date(text).toLocaleString()
        }, {
          dataIndex: 'actions',
          title: '操作',
          width: 260,
          fixed: 'right',
          customRender: ({
            record
          }) => useTableAction({
            list: [{
              title: '详情',
              type: 'default',
              onClick: () => handleViewDetail(record)
            }, {
              title: '检测',
              type: 'primary',
              onClick: () => handleLinkCheck(record)
            }, ...(record.status === SHARE_STATUS.ONLINE ? [{
              title: '下架',
              type: 'danger',
              onClick: () => handleRemove(record)
            }] : record.status === SHARE_STATUS.OFFLINE ? [{
              title: '恢复',
              type: 'default',
              onClick: () => handleRestore(record)
            }] : [])]
          })
        }]
      }
    });

    // 预加载分类用于列渲染
    store.fetchCategories();
  }
});
export default __default__
__default__.__hmrId = "bd164e2c"
__VUE_HMR_RUNTIME__.createRecord("bd164e2c", __default__)
import.meta.hot.accept(({default: __default}) => {
__VUE_HMR_RUNTIME__.reload("bd164e2c", __default)
})
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJkZWZpbmVDb21wb25lbnQiLCJvbkJlZm9yZVVubW91bnQiLCJyZWYiLCJjcmVhdGVWTm9kZSIsIl9jcmVhdGVWTm9kZSIsIkZyYWdtZW50IiwiX0ZyYWdtZW50IiwiY3JlYXRlVGV4dFZOb2RlIiwiX2NyZWF0ZVRleHRWTm9kZSIsIkJ1dHRvbiIsIlRhZyIsIm1lc3NhZ2UiLCJ1c2VNb2RhbCIsInVzZVNlYXJjaFRhYmxlIiwidXNlVGFibGVBY3Rpb24iLCJ1c2VTaGFyZVN0b3JlIiwicmVhbHRpbWVDbGllbnQiLCJhZG1pbkdldFNoYXJlRGV0YWlsIiwiYWRtaW5SZW1vdmVTaGFyZSIsImFkbWluUmVzdG9yZVNoYXJlIiwiYWRtaW5MaW5rQ2hlY2siLCJhZG1pblRtZGJFbnJpY2hCeUlkcyIsInVzZUNvcHkiLCJTSEFSRV9TVEFUVVMiLCJMSU5LX1NUQVRVUyIsIlNIQVJFX1NPVVJDRV9UWVBFIiwiU0hBUkVfU1RBVFVTX1RBR19MQUJFTCIsIkxJTktfU1RBVFVTX1RBR19MQUJFTCIsIlNPVVJDRV9UWVBFX1RBR19MQUJFTCIsIlBMQVRGT1JNX0xBQkVMUyIsIlNoYXJlRGV0YWlsTW9kYWwiLCJyb3V0ZU1ldGEiLCJ0aXRsZSIsImljb24iLCJvcmRlciIsInJlcXVpcmVzQXV0aCIsInBlcm1pc3Npb24iLCJuYW1lIiwic2V0dXAiLCJzdG9yZSIsImNvcHkiLCJoYW5kbGVSZW1vdmUiLCJyZWNvcmQiLCJpZCIsInJlZnJlc2giLCJoYW5kbGVSZXN0b3JlIiwiaGFuZGxlVmlld0RldGFpbCIsInJlcyIsImlzU3VjY2VzcyIsImVycm9yIiwiZGV0YWlsIiwiZ2V0RGF0YSIsIm1vZGFsIiwid2lkdGgiLCJyb290Q2xhc3NOYW1lIiwiY29udGVudCIsImNhdGVnb3JpZXMiLCJhY3Rpb25zIiwidXJsIiwib25DbGljayIsIndpbmRvdyIsIm9wZW4iLCJkZWZhdWx0IiwiY2xvc2UiLCJoYW5kbGVMaW5rQ2hlY2siLCJMSU5LX0NIRUNLX01TR19LRVkiLCJsaW5rQ2hlY2tBY3RpdmUiLCJsaW5rQ2hlY2tVbnN1YnMiLCJsaW5rQ2hlY2tUaW1lb3V0VGltZXIiLCJ0ZWFyZG93bkxpbmtDaGVjayIsImNsb3NlVG9hc3QiLCJmb3JFYWNoIiwidW5zdWIiLCJjbGVhclRpbWVvdXQiLCJkZXN0cm95Iiwic3RhcnRMaW5rQ2hlY2siLCJwYXJhbXMiLCJ3YXJuaW5nIiwic3RhcnQiLCJqb2JJZCIsImluZm8iLCJsb2FkaW5nIiwia2V5IiwidG90YWwiLCJkdXJhdGlvbiIsInNldFRpbWVvdXQiLCJzdWJzY3JpYmUiLCJldmVudCIsInAiLCJkYXRhIiwiY3VycmVudCIsInN1bW1hcnkiLCJ2YWxpZCIsImludmFsaWQiLCJzIiwic3VjY2VzcyIsImVyciIsImlkcyIsImhhbmRsZUJhdGNoTGlua0NoZWNrIiwic2NvcGUiLCJsaW1pdCIsInNlbGVjdGVkUm93S2V5cyIsInJvd1NlbGVjdGlvbiIsIm9uQ2hhbmdlIiwia2V5cyIsInZhbHVlIiwibWFwIiwiU3RyaW5nIiwiY2xlYXJTZWxlY3Rpb24iLCJoYW5kbGVDaGVja1NlbGVjdGVkIiwibGVuZ3RoIiwiVE1EQl9FTlJJQ0hfTVNHX0tFWSIsInRtZGJFbnJpY2hBY3RpdmUiLCJ0bWRiRW5yaWNoVW5zdWJzIiwidG1kYkVucmljaFRpbWVvdXRUaW1lciIsInRlYXJkb3duVG1kYkVucmljaCIsImhhbmRsZUJhdGNoVG1kYkVucmljaCIsImVucmljaGVkIiwibm90Rm91bmQiLCJmYWlsZWQiLCJoYW5kbGVFbnJpY2hTZWxlY3RlZCIsInJlbmRlclRvb2xiYXIiLCJUYWJsZSIsImNsYXNzTmFtZSIsInJlcXVlc3RVUkwiLCJmaWx0ZXIiLCJsaXN0IiwibGFiZWwiLCJ0eXBlIiwiZml4ZWQiLCJmbGV4IiwibWluV2lkdGgiLCJhdXRvU2VhcmNoT25DaGFuZ2UiLCJjb25maWciLCJvcHRpb25zIiwiT05MSU5FIiwiT0ZGTElORSIsIkRFTEVURUQiLCJVTkNIRUNLRUQiLCJWQUxJRCIsIklOVkFMSUQiLCJFUlJPUiIsIk1BTlVBTCIsIkNSQVdMIiwib25JbnRlcmNlcHRSZXF1ZXN0Iiwic2l6ZSIsImtleXdvcmQiLCJwbGF0Zm9ybSIsInVuZGVmaW5lZCIsInN0YXR1cyIsIk51bWJlciIsImxpbmtTdGF0dXMiLCJzb3VyY2VUeXBlIiwidGFibGUiLCJjb2x1bW5zIiwiZGF0YUluZGV4IiwiY3VzdG9tUmVuZGVyIiwidGV4dCIsImZpbmQiLCJjIiwiY29uZiIsImNvbG9yIiwiRGF0ZSIsInRvTG9jYWxlU3RyaW5nIiwiZmV0Y2hDYXRlZ29yaWVzIl0sInNvdXJjZXMiOlsiaW5kZXgudHN4Il0sInNvdXJjZXNDb250ZW50IjpbIi8qKlxyXG4gKiBBZG1pbiBTaGFyZSBMaXN0IC0g5ZCO5Y+w5YiG5Lqr566h55CG5YiX6KGoXHJcbiAqXHJcbiAqIFN0b3J5OiA1LjItc2hhcmUtbWFuYWdlbWVudC1saXN077yI6aaW5qyh6JC95ZywIHVzZVNlYXJjaFRhYmxl77yJXHJcbiAqIOmBteW+qiBza2lsbDogdXNlLXNlYXJjaC10YWJsZS1tb2RhbC9TS0lMTC5tZFxyXG4gKi9cclxuXHJcbmltcG9ydCB7IGRlZmluZUNvbXBvbmVudCwgY29tcHV0ZWQsIG9uQmVmb3JlVW5tb3VudCwgcmVmIH0gZnJvbSAndnVlJ1xyXG5pbXBvcnQgeyBCdXR0b24sIFRhZywgbWVzc2FnZSB9IGZyb20gJ0Bwa2cvdWknXHJcbmltcG9ydCB7IHVzZU1vZGFsLCB1c2VTZWFyY2hUYWJsZSwgdXNlVGFibGVBY3Rpb24gfSBmcm9tICdAcGtnL2NvcmUnXHJcbmltcG9ydCB7IHVzZVNoYXJlU3RvcmUgfSBmcm9tICdAL3N0b3JlL3NoYXJlJ1xyXG5pbXBvcnQgeyByZWFsdGltZUNsaWVudCwgdHlwZSBSZWFsdGltZUV2ZW50IH0gZnJvbSAnQC9zZXJ2aWNlcy9yZWFsdGltZUNsaWVudCdcclxuaW1wb3J0IHtcclxuICBhZG1pbkdldFNoYXJlRGV0YWlsLFxyXG4gIGFkbWluUmVtb3ZlU2hhcmUsXHJcbiAgYWRtaW5SZXN0b3JlU2hhcmUsXHJcbiAgYWRtaW5MaW5rQ2hlY2ssXHJcbiAgYWRtaW5UbWRiRW5yaWNoQnlJZHMsXHJcbiAgdHlwZSBMaW5rQ2hlY2tQYXJhbXMsXHJcbiAgdHlwZSBMaW5rQ2hlY2tQcm9ncmVzcyxcclxuICB0eXBlIExpbmtDaGVja1N1bW1hcnksXHJcbiAgdHlwZSBUbWRiRW5yaWNoUHJvZ3Jlc3MsXHJcbiAgdHlwZSBUbWRiRW5yaWNoU3VtbWFyeSxcclxuICB0eXBlIFNoYXJlSXRlbVxyXG59IGZyb20gJ0AvYXBpL3NoYXJlJ1xyXG5pbXBvcnQgdHlwZSB7IFJvdXRlTWV0YSB9IGZyb20gJ0Avcm91dGVyL3JvdXRlTWV0YSdcclxuaW1wb3J0IHsgdXNlQ29weSB9IGZyb20gJ0AvY29tcG9zYWJsZXMvdXNlQ29weSdcclxuaW1wb3J0IHsgU0hBUkVfU1RBVFVTLCBMSU5LX1NUQVRVUywgU0hBUkVfU09VUkNFX1RZUEUsIFNIQVJFX1NUQVRVU19UQUdfTEFCRUwsIExJTktfU1RBVFVTX1RBR19MQUJFTCwgU09VUkNFX1RZUEVfVEFHX0xBQkVMLCBQTEFURk9STV9MQUJFTFMgfSBmcm9tICdAL2NvbnN0YW50cy9zaGFyZSdcclxuaW1wb3J0IFNoYXJlRGV0YWlsTW9kYWwgZnJvbSAnLi9jb21wb25lbnRzL1NoYXJlRGV0YWlsTW9kYWwnXHJcbmltcG9ydCAnLi9pbmRleC5zY3NzJ1xyXG5cclxuZXhwb3J0IGNvbnN0IHJvdXRlTWV0YTogUm91dGVNZXRhID0ge1xyXG4gIHRpdGxlOiAn5YiG5Lqr566h55CGJyxcclxuICBpY29uOiAnTGlzdCcsXHJcbiAgb3JkZXI6IDEsXHJcbiAgcmVxdWlyZXNBdXRoOiB0cnVlLFxyXG4gIHBlcm1pc3Npb246ICdzaGFyZTptYW5hZ2UnXHJcbn1cclxuXHJcbmV4cG9ydCBkZWZhdWx0IGRlZmluZUNvbXBvbmVudCh7XHJcbiAgbmFtZTogJ0FkbWluU2hhcmVMaXN0JyxcclxuICBzZXR1cCgpIHtcclxuICAgIGNvbnN0IHN0b3JlID0gdXNlU2hhcmVTdG9yZSgpXHJcbiAgICBjb25zdCB7IGNvcHkgfSA9IHVzZUNvcHkoKVxyXG5cclxuICAgIGNvbnN0IGhhbmRsZVJlbW92ZSA9IGFzeW5jIChyZWNvcmQ6IGFueSkgPT4ge1xyXG4gICAgICBhd2FpdCBhZG1pblJlbW92ZVNoYXJlKHJlY29yZC5pZClcclxuICAgICAgcmVmcmVzaCgpXHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgaGFuZGxlUmVzdG9yZSA9IGFzeW5jIChyZWNvcmQ6IGFueSkgPT4ge1xyXG4gICAgICBhd2FpdCBhZG1pblJlc3RvcmVTaGFyZShyZWNvcmQuaWQpXHJcbiAgICAgIHJlZnJlc2goKVxyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IGhhbmRsZVZpZXdEZXRhaWwgPSBhc3luYyAocmVjb3JkOiBTaGFyZUl0ZW0pID0+IHtcclxuICAgICAgdHJ5IHtcclxuICAgICAgICBjb25zdCByZXMgPSBhd2FpdCBhZG1pbkdldFNoYXJlRGV0YWlsKHJlY29yZC5pZClcclxuICAgICAgICBpZiAoIXJlcz8uaXNTdWNjZXNzKCkpIHtcclxuICAgICAgICAgIG1lc3NhZ2UuZXJyb3IoJ+iOt+WPluivpuaDheWksei0pScpXHJcbiAgICAgICAgICByZXR1cm5cclxuICAgICAgICB9XHJcbiAgICAgICAgY29uc3QgZGV0YWlsID0gcmVzLmdldERhdGEoKVxyXG4gICAgICAgIGlmICghZGV0YWlsKSB7XHJcbiAgICAgICAgICBtZXNzYWdlLmVycm9yKCfojrflj5bor6bmg4XlpLHotKUnKVxyXG4gICAgICAgICAgcmV0dXJuXHJcbiAgICAgICAgfVxyXG4gICAgICAgIGxldCBtb2RhbDogeyBjbG9zZT86ICgpID0+IHZvaWQgfSB8IG51bGwgPSBudWxsXHJcbiAgICAgICAgbW9kYWwgPSB1c2VNb2RhbCh7XHJcbiAgICAgICAgICB0aXRsZTogJ+i1hOa6kOivpuaDhScsXHJcbiAgICAgICAgICB3aWR0aDogNzYwLFxyXG4gICAgICAgICAgcm9vdENsYXNzTmFtZTogJ2FkbWluLXNoYXJlLWRldGFpbC1tb2RhbCcsXHJcbiAgICAgICAgICBjb250ZW50OiAoKSA9PiA8U2hhcmVEZXRhaWxNb2RhbCBkZXRhaWw9e2RldGFpbH0gY2F0ZWdvcmllcz17c3RvcmUuY2F0ZWdvcmllc30gLz4sXHJcbiAgICAgICAgICBhY3Rpb25zOiAoKSA9PiAoXHJcbiAgICAgICAgICAgIDw+XHJcbiAgICAgICAgICAgICAge2RldGFpbC51cmwgJiYgKFxyXG4gICAgICAgICAgICAgICAgPEJ1dHRvbiB0eXBlPVwicHJpbWFyeVwiIG9uQ2xpY2s9eygpID0+IHdpbmRvdy5vcGVuKGRldGFpbC51cmwsICdfYmxhbmsnLCAnbm9vcGVuZXInKX0+XHJcbiAgICAgICAgICAgICAgICAgIOaJk+W8gOe9keebmOmTvuaOpVxyXG4gICAgICAgICAgICAgICAgPC9CdXR0b24+XHJcbiAgICAgICAgICAgICAgKX1cclxuICAgICAgICAgICAgICB7ZGV0YWlsLnVybCAmJiA8QnV0dG9uIG9uQ2xpY2s9eygpID0+IGNvcHkoZGV0YWlsLnVybCl9PuWkjeWItumTvuaOpTwvQnV0dG9uPn1cclxuICAgICAgICAgICAgICA8QnV0dG9uXHJcbiAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiB7XHJcbiAgICAgICAgICAgICAgICAgIG1vZGFsPy5jbG9zZT8uKClcclxuICAgICAgICAgICAgICAgICAgaGFuZGxlTGlua0NoZWNrKHJlY29yZClcclxuICAgICAgICAgICAgICAgIH19XHJcbiAgICAgICAgICAgICAgPlxyXG4gICAgICAgICAgICAgICAg5qOA5rWL5q2k6ZO+5o6lXHJcbiAgICAgICAgICAgICAgPC9CdXR0b24+XHJcbiAgICAgICAgICAgICAgPEJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBtb2RhbD8uY2xvc2U/LigpfT7lhbPpl608L0J1dHRvbj5cclxuICAgICAgICAgICAgPC8+XHJcbiAgICAgICAgICApXHJcbiAgICAgICAgfSlcclxuICAgICAgfSBjYXRjaCB7XHJcbiAgICAgICAgbWVzc2FnZS5lcnJvcign6I635Y+W6K+m5oOF5aSx6LSlJylcclxuICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IExJTktfQ0hFQ0tfTVNHX0tFWSA9ICdhZG1pbi1zaGFyZS1saW5rLWNoZWNrJ1xyXG5cclxuICAgIGxldCBsaW5rQ2hlY2tBY3RpdmUgPSBmYWxzZVxyXG4gICAgbGV0IGxpbmtDaGVja1Vuc3ViczogQXJyYXk8KCkgPT4gdm9pZD4gPSBbXVxyXG4gICAgbGV0IGxpbmtDaGVja1RpbWVvdXRUaW1lcjogUmV0dXJuVHlwZTx0eXBlb2Ygc2V0VGltZW91dD4gfCBudWxsID0gbnVsbFxyXG5cclxuICAgIGNvbnN0IHRlYXJkb3duTGlua0NoZWNrID0gKGNsb3NlVG9hc3Q6IGJvb2xlYW4pID0+IHtcclxuICAgICAgbGlua0NoZWNrVW5zdWJzLmZvckVhY2godW5zdWIgPT4gdW5zdWIoKSlcclxuICAgICAgbGlua0NoZWNrVW5zdWJzID0gW11cclxuICAgICAgaWYgKGxpbmtDaGVja1RpbWVvdXRUaW1lcikgY2xlYXJUaW1lb3V0KGxpbmtDaGVja1RpbWVvdXRUaW1lcilcclxuICAgICAgbGlua0NoZWNrVGltZW91dFRpbWVyID0gbnVsbFxyXG4gICAgICBpZiAoY2xvc2VUb2FzdCkgbWVzc2FnZS5kZXN0cm95KExJTktfQ0hFQ0tfTVNHX0tFWSlcclxuICAgICAgbGlua0NoZWNrQWN0aXZlID0gZmFsc2VcclxuICAgIH1cclxuXHJcbiAgICAvLyDnprvlvIDpobXpnaLml7bpgIDorqLvvJvmnI3liqHnq6/ku7vliqHnu6fnu63ot5HlrozlubblhpnlupPvvIznu5PmnpzlnKjliJfooajph4zlj6/op4FcclxuICAgIG9uQmVmb3JlVW5tb3VudCgoKSA9PiB0ZWFyZG93bkxpbmtDaGVjayh0cnVlKSlcclxuXHJcbiAgICAvKipcclxuICAgICAqIOinpuWPkemTvuaOpeajgOa1i++8iOWNleadoS/mibnph4/lhbHnlKjvvInvvJpIVFRQIOWPquaNouWbniBqb2JJZCDlubbnq4vljbPov5Tlm57vvIxcclxuICAgICAqIOmAkOadoei/m+W6pue7jyBXUyDmjqjpgIHvvIhzaGFyZTpsaW5rLWNoZWNrOntqb2JJZH06cHJvZ3Jlc3MvZmluaXNoZWTvvIlcclxuICAgICAqL1xyXG4gICAgY29uc3Qgc3RhcnRMaW5rQ2hlY2sgPSBhc3luYyAocGFyYW1zOiBMaW5rQ2hlY2tQYXJhbXMpID0+IHtcclxuICAgICAgaWYgKGxpbmtDaGVja0FjdGl2ZSkge1xyXG4gICAgICAgIG1lc3NhZ2Uud2FybmluZygn5bey5pyJ6ZO+5o6l5qOA5rWL5Lu75Yqh6L+b6KGM5Lit77yM6K+3562J5b6F5a6M5oiQJylcclxuICAgICAgICByZXR1cm5cclxuICAgICAgfVxyXG4gICAgICBsaW5rQ2hlY2tBY3RpdmUgPSB0cnVlXHJcbiAgICAgIHRyeSB7XHJcbiAgICAgICAgY29uc3QgcmVzID0gYXdhaXQgYWRtaW5MaW5rQ2hlY2socGFyYW1zKVxyXG4gICAgICAgIGNvbnN0IHN0YXJ0ID0gcmVzPy5nZXREYXRhKClcclxuICAgICAgICBpZiAoIXN0YXJ0Py5qb2JJZCkge1xyXG4gICAgICAgICAgbWVzc2FnZS5pbmZvKCfmsqHmnInlvoXmo4DmtYvnmoTpk77mjqUnKVxyXG4gICAgICAgICAgbGlua0NoZWNrQWN0aXZlID0gZmFsc2VcclxuICAgICAgICAgIHJldHVyblxyXG4gICAgICAgIH1cclxuICAgICAgICBtZXNzYWdlLmxvYWRpbmcoeyBrZXk6IExJTktfQ0hFQ0tfTVNHX0tFWSwgY29udGVudDogYOmTvuaOpeajgOa1i+S4rSAwLyR7c3RhcnQudG90YWx94oCmYCwgZHVyYXRpb246IDAgfSlcclxuICAgICAgICAvLyDlronlhajotoXml7bvvJrkuovku7bmgLvnur/ml6Dph43mlL7vvIxXUyDmlq3nur/mnJ/pl7TnmoTkuovku7bkvJrkuKLlpLHvvJvotoXml7bliJnop6PpmaTljaDnlKjvvIxcclxuICAgICAgICAvLyDmnI3liqHnq6/ku7vliqHnu6fnu63ot5HlrozlubblhpnlupPvvIznu5PmnpznqI3lkI7liLfmlrDliJfooajlj6/op4FcclxuICAgICAgICBsaW5rQ2hlY2tUaW1lb3V0VGltZXIgPSBzZXRUaW1lb3V0KCgpID0+IHtcclxuICAgICAgICAgIHRlYXJkb3duTGlua0NoZWNrKHRydWUpXHJcbiAgICAgICAgICBtZXNzYWdlLmluZm8oJ+ajgOa1i+iAl+aXtui+g+mVv++8jOW3sui9rOWFpeWQjuWPsOe7p+e7reaJp+ihjO+8jOe7k+aenOivt+eojeWQjuWIt+aWsOWIl+ihqOafpeeciycpXHJcbiAgICAgICAgfSwgc3RhcnQudG90YWwgKiAxNV8wMDAgKyAzMF8wMDApXHJcbiAgICAgICAgbGlua0NoZWNrVW5zdWJzID0gW1xyXG4gICAgICAgICAgcmVhbHRpbWVDbGllbnQuc3Vic2NyaWJlKFxyXG4gICAgICAgICAgICBgc2hhcmU6bGluay1jaGVjazoke3N0YXJ0LmpvYklkfTpwcm9ncmVzc2AsXHJcbiAgICAgICAgICAgIChldmVudDogUmVhbHRpbWVFdmVudDxMaW5rQ2hlY2tQcm9ncmVzcz4pID0+IHtcclxuICAgICAgICAgICAgICBjb25zdCBwID0gZXZlbnQuZGF0YVxyXG4gICAgICAgICAgICAgIG1lc3NhZ2UubG9hZGluZyh7XHJcbiAgICAgICAgICAgICAgICBrZXk6IExJTktfQ0hFQ0tfTVNHX0tFWSxcclxuICAgICAgICAgICAgICAgIGNvbnRlbnQ6IGDpk77mjqXmo4DmtYvkuK0gJHtwLmN1cnJlbnR9LyR7cC50b3RhbH3vvIjmnInmlYggJHtwLnN1bW1hcnkudmFsaWR9IC8g5aSx5pWIICR7cC5zdW1tYXJ5LmludmFsaWR9IC8g5byC5bi4ICR7cC5zdW1tYXJ5LmVycm9yfe+8ieKApmAsXHJcbiAgICAgICAgICAgICAgICBkdXJhdGlvbjogMFxyXG4gICAgICAgICAgICAgIH0pXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICksXHJcbiAgICAgICAgICByZWFsdGltZUNsaWVudC5zdWJzY3JpYmUoXHJcbiAgICAgICAgICAgIGBzaGFyZTpsaW5rLWNoZWNrOiR7c3RhcnQuam9iSWR9OmZpbmlzaGVkYCxcclxuICAgICAgICAgICAgKGV2ZW50OiBSZWFsdGltZUV2ZW50PExpbmtDaGVja1N1bW1hcnk+KSA9PiB7XHJcbiAgICAgICAgICAgICAgY29uc3QgcyA9IGV2ZW50LmRhdGFcclxuICAgICAgICAgICAgICB0ZWFyZG93bkxpbmtDaGVjayhmYWxzZSlcclxuICAgICAgICAgICAgICBtZXNzYWdlLnN1Y2Nlc3Moe1xyXG4gICAgICAgICAgICAgICAga2V5OiBMSU5LX0NIRUNLX01TR19LRVksXHJcbiAgICAgICAgICAgICAgICBjb250ZW50OiBg5qOA5rWL5a6M5oiQ77ya5pyJ5pWIICR7cy52YWxpZH0gLyDlpLHmlYggJHtzLmludmFsaWR9IC8g5byC5bi4ICR7cy5lcnJvcn3vvIzlhbEgJHtzLnRvdGFsfSDmnaFgLFxyXG4gICAgICAgICAgICAgICAgZHVyYXRpb246IDVcclxuICAgICAgICAgICAgICB9KVxyXG4gICAgICAgICAgICAgIHJlZnJlc2goKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICApXHJcbiAgICAgICAgXVxyXG4gICAgICB9IGNhdGNoIChlcnI6IGFueSkge1xyXG4gICAgICAgIG1lc3NhZ2UuZXJyb3IoZXJyPy5tZXNzYWdlIHx8ICfop6blj5Hmo4DmtYvlpLHotKUnKVxyXG4gICAgICAgIGxpbmtDaGVja0FjdGl2ZSA9IGZhbHNlXHJcbiAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBoYW5kbGVMaW5rQ2hlY2sgPSAocmVjb3JkOiBhbnkpID0+IHN0YXJ0TGlua0NoZWNrKHsgaWRzOiBbcmVjb3JkLmlkXSB9KVxyXG5cclxuICAgIGNvbnN0IGhhbmRsZUJhdGNoTGlua0NoZWNrID0gKCkgPT4gc3RhcnRMaW5rQ2hlY2soeyBzY29wZTogJ3BlbmRpbmcnLCBsaW1pdDogMjAgfSlcclxuXHJcbiAgICAvLyA9PT09PT09PT09IOWkmumAieaJuemHj+aTjeS9nCA9PT09PT09PT09XHJcbiAgICAvLyBTZWFyY2hUYWJsZSDnmoQgcm93U2VsZWN0aW9uIHByb3Ag5aOw5piO5Li6IE9iamVjdCDkuJQgSlNYIHNwcmVhZCDkuI3op6PljIUgcmVm77yaXHJcbiAgICAvLyBzZWxlY3RlZFJvd0tleXMg5LygIHJlZiDmnKzkvZPvvIh2dWUg55qE5ZON5bqU5byP6L2s5o2i5ZyoIGFudGQg5YaF6YOoIHRvUmF3IOivu+WPluaXtueUn+aViO+8ieS4jeWPr+mdoO+8jFxyXG4gICAgLy8g6L+Z6YeM5Lyg5pmu6YCa5a+56LGh5YyF6KO5IHJlZu+8iGFudGQtdnVlIOWGhemDqOWvuSBzZWxlY3RlZFJvd0tleXMg5pSv5oyBIFJlZu+8ie+8jFxyXG4gICAgLy8gb25DaGFuZ2Ug5omL5Yqo5ZCM5q2l5ZueIHJlZu+8jHRvb2xiYXIg6K6h5pWw6ZqP5LmL5ZON5bqU5pu05pawXHJcbiAgICBjb25zdCBzZWxlY3RlZFJvd0tleXMgPSByZWY8c3RyaW5nW10+KFtdKVxyXG4gICAgY29uc3Qgcm93U2VsZWN0aW9uID0ge1xyXG4gICAgICBzZWxlY3RlZFJvd0tleXM6IHNlbGVjdGVkUm93S2V5cyxcclxuICAgICAgb25DaGFuZ2U6IChrZXlzOiAoc3RyaW5nIHwgbnVtYmVyKVtdKSA9PiB7XHJcbiAgICAgICAgc2VsZWN0ZWRSb3dLZXlzLnZhbHVlID0ga2V5cy5tYXAoU3RyaW5nKVxyXG4gICAgICB9XHJcbiAgICB9XHJcbiAgICBjb25zdCBjbGVhclNlbGVjdGlvbiA9ICgpID0+IHtcclxuICAgICAgc2VsZWN0ZWRSb3dLZXlzLnZhbHVlID0gW11cclxuICAgIH1cclxuICAgIGNvbnN0IGhhbmRsZUNoZWNrU2VsZWN0ZWQgPSAoKSA9PiB7XHJcbiAgICAgIGNvbnN0IGlkcyA9IHNlbGVjdGVkUm93S2V5cy52YWx1ZVxyXG4gICAgICBpZiAoIWlkcy5sZW5ndGgpIHJldHVyblxyXG4gICAgICBpZiAoaWRzLmxlbmd0aCA+IDUwKSB7XHJcbiAgICAgICAgbWVzc2FnZS53YXJuaW5nKGDljZXmrKHmnIDlpJrmo4DmtYsgNTAg5p2h77yM5b2T5YmN5bey6YCJICR7aWRzLmxlbmd0aH0g5p2h77yM6K+35YeP5bCR6YCJ5Lit5pWw6YePYClcclxuICAgICAgICByZXR1cm5cclxuICAgICAgfVxyXG4gICAgICBzdGFydExpbmtDaGVjayh7IGlkcywgbGltaXQ6IGlkcy5sZW5ndGggfSlcclxuICAgIH1cclxuICAgIC8vID09PT09PT09PT0gVE1EQiDmibnph4/ljLnphY3vvIjlvILmraXku7vliqEgKyBXUyDov5vluqbvvIzplZzlg4/pk77mjqXmo4DmtYvmqKHlvI/vvIkgPT09PT09PT09PVxyXG4gICAgY29uc3QgVE1EQl9FTlJJQ0hfTVNHX0tFWSA9ICdhZG1pbi1zaGFyZS10bWRiLWVucmljaCdcclxuXHJcbiAgICBsZXQgdG1kYkVucmljaEFjdGl2ZSA9IGZhbHNlXHJcbiAgICBsZXQgdG1kYkVucmljaFVuc3ViczogQXJyYXk8KCkgPT4gdm9pZD4gPSBbXVxyXG4gICAgbGV0IHRtZGJFbnJpY2hUaW1lb3V0VGltZXI6IFJldHVyblR5cGU8dHlwZW9mIHNldFRpbWVvdXQ+IHwgbnVsbCA9IG51bGxcclxuXHJcbiAgICBjb25zdCB0ZWFyZG93blRtZGJFbnJpY2ggPSAoY2xvc2VUb2FzdDogYm9vbGVhbikgPT4ge1xyXG4gICAgICB0bWRiRW5yaWNoVW5zdWJzLmZvckVhY2godW5zdWIgPT4gdW5zdWIoKSlcclxuICAgICAgdG1kYkVucmljaFVuc3VicyA9IFtdXHJcbiAgICAgIGlmICh0bWRiRW5yaWNoVGltZW91dFRpbWVyKSBjbGVhclRpbWVvdXQodG1kYkVucmljaFRpbWVvdXRUaW1lcilcclxuICAgICAgdG1kYkVucmljaFRpbWVvdXRUaW1lciA9IG51bGxcclxuICAgICAgaWYgKGNsb3NlVG9hc3QpIG1lc3NhZ2UuZGVzdHJveShUTURCX0VOUklDSF9NU0dfS0VZKVxyXG4gICAgICB0bWRiRW5yaWNoQWN0aXZlID0gZmFsc2VcclxuICAgIH1cclxuXHJcbiAgICBvbkJlZm9yZVVubW91bnQoKCkgPT4gdGVhcmRvd25UbWRiRW5yaWNoKHRydWUpKVxyXG5cclxuICAgIGNvbnN0IGhhbmRsZUJhdGNoVG1kYkVucmljaCA9IGFzeW5jIChpZHM6IHN0cmluZ1tdKSA9PiB7XHJcbiAgICAgIGlmICh0bWRiRW5yaWNoQWN0aXZlKSB7XHJcbiAgICAgICAgbWVzc2FnZS53YXJuaW5nKCflt7LmnIkgVE1EQiDljLnphY3ku7vliqHov5vooYzkuK3vvIzor7fnrYnlvoXlrozmiJAnKVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgICB9XHJcbiAgICAgIGxldCBtb2RhbDogeyBjbG9zZT86ICgpID0+IHZvaWQgfSB8IG51bGwgPSBudWxsXHJcbiAgICAgIG1vZGFsID0gdXNlTW9kYWwoe1xyXG4gICAgICAgIHRpdGxlOiAn5om56YeP5Yy56YWNIFRNREInLFxyXG4gICAgICAgIHdpZHRoOiA0MjAsXHJcbiAgICAgICAgY29udGVudDogKCkgPT4gKFxyXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImFkbWluLXNoYXJlLWVucmljaC1jb25maXJtXCI+XHJcbiAgICAgICAgICAgIOWwhuWvuemAieS4reeahCA8Yj57aWRzLmxlbmd0aH08L2I+IOadoei1hOa6kOmHjeaWsOaJp+ihjO+8mlxyXG4gICAgICAgICAgICA8YnIgLz4xLiDmjqLmtYvnvZHnm5jliIbkuqvnmoTnnJ/lrp7moIfpopgv5paH5Lu25qCRXHJcbiAgICAgICAgICAgIDxiciAvPjIuIOeUqOecn+Wunuagh+mimOWMuemFjSBUTURCIOWumOaWueadoeebruW5tuimhueblueOsOacieWFg+aVsOaNrlxyXG4gICAgICAgICAgICA8YnIgLz5cclxuICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJhZG1pbi1zaGFyZS1lbnJpY2gtY29uZmlybV9fd2FyblwiPuazqOaEj++8muW3suato+ehruWMuemFjeeahOiusOW9leS5n+S8muiiq+mHjeaWsOWMuemFjeimhuebluOAgjwvc3Bhbj5cclxuICAgICAgICAgIDwvZGl2PlxyXG4gICAgICAgICksXHJcbiAgICAgICAgYWN0aW9uczogKCkgPT4gKFxyXG4gICAgICAgICAgPD5cclxuICAgICAgICAgICAgPEJ1dHRvblxyXG4gICAgICAgICAgICAgIHR5cGU9XCJwcmltYXJ5XCJcclxuICAgICAgICAgICAgICBvbkNsaWNrPXthc3luYyAoKSA9PiB7XHJcbiAgICAgICAgICAgICAgICBtb2RhbD8uY2xvc2U/LigpXHJcbiAgICAgICAgICAgICAgICB0bWRiRW5yaWNoQWN0aXZlID0gdHJ1ZVxyXG4gICAgICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgICAgY29uc3QgcmVzID0gYXdhaXQgYWRtaW5UbWRiRW5yaWNoQnlJZHMoaWRzKVxyXG4gICAgICAgICAgICAgICAgICBjb25zdCBzdGFydCA9IHJlcz8uZ2V0RGF0YSgpXHJcbiAgICAgICAgICAgICAgICAgIGlmICghc3RhcnQ/LmpvYklkKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgbWVzc2FnZS5pbmZvKCfmsqHmnInlj6/ljLnphY3nmoTorrDlvZUnKVxyXG4gICAgICAgICAgICAgICAgICAgIHRtZGJFbnJpY2hBY3RpdmUgPSBmYWxzZVxyXG4gICAgICAgICAgICAgICAgICAgIHJldHVyblxyXG4gICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgIG1lc3NhZ2UubG9hZGluZyh7IGtleTogVE1EQl9FTlJJQ0hfTVNHX0tFWSwgY29udGVudDogYFRNREIg5Yy56YWN5LitIDAvJHtzdGFydC50b3RhbH3igKZgLCBkdXJhdGlvbjogMCB9KVxyXG4gICAgICAgICAgICAgICAgICB0bWRiRW5yaWNoVGltZW91dFRpbWVyID0gc2V0VGltZW91dCgoKSA9PiB7XHJcbiAgICAgICAgICAgICAgICAgICAgdGVhcmRvd25UbWRiRW5yaWNoKHRydWUpXHJcbiAgICAgICAgICAgICAgICAgICAgbWVzc2FnZS5pbmZvKCfljLnphY3ogJfml7bovoPplb/vvIzlt7LovazlhaXlkI7lj7Dnu6fnu63miafooYzvvIznu5Pmnpzor7fnqI3lkI7liLfmlrDliJfooajmn6XnnIsnKVxyXG4gICAgICAgICAgICAgICAgICB9LCBzdGFydC50b3RhbCAqIDIwXzAwMCArIDYwXzAwMClcclxuICAgICAgICAgICAgICAgICAgdG1kYkVucmljaFVuc3VicyA9IFtcclxuICAgICAgICAgICAgICAgICAgICByZWFsdGltZUNsaWVudC5zdWJzY3JpYmUoXHJcbiAgICAgICAgICAgICAgICAgICAgICBgc2hhcmU6dG1kYi1lbnJpY2g6JHtzdGFydC5qb2JJZH06cHJvZ3Jlc3NgLFxyXG4gICAgICAgICAgICAgICAgICAgICAgKGV2ZW50OiBSZWFsdGltZUV2ZW50PFRtZGJFbnJpY2hQcm9ncmVzcz4pID0+IHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgcCA9IGV2ZW50LmRhdGFcclxuICAgICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZS5sb2FkaW5nKHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICBrZXk6IFRNREJfRU5SSUNIX01TR19LRVksXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgY29udGVudDogYFRNREIg5Yy56YWN5LitICR7cC5jdXJyZW50fS8ke3AudG90YWx977yI5oiQ5YqfICR7cC5zdW1tYXJ5LmVucmljaGVkfSAvIOacquWMuemFjSAke3Auc3VtbWFyeS5ub3RGb3VuZH0gLyDlpLHotKUgJHtwLnN1bW1hcnkuZmFpbGVkfe+8ieKApmAsXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgZHVyYXRpb246IDBcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSlcclxuICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICApLFxyXG4gICAgICAgICAgICAgICAgICAgIHJlYWx0aW1lQ2xpZW50LnN1YnNjcmliZShcclxuICAgICAgICAgICAgICAgICAgICAgIGBzaGFyZTp0bWRiLWVucmljaDoke3N0YXJ0LmpvYklkfTpmaW5pc2hlZGAsXHJcbiAgICAgICAgICAgICAgICAgICAgICAoZXZlbnQ6IFJlYWx0aW1lRXZlbnQ8VG1kYkVucmljaFN1bW1hcnk+KSA9PiB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHMgPSBldmVudC5kYXRhXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRlYXJkb3duVG1kYkVucmljaChmYWxzZSlcclxuICAgICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZS5zdWNjZXNzKHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICBrZXk6IFRNREJfRU5SSUNIX01TR19LRVksXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgY29udGVudDogYFRNREIg5Yy56YWN5a6M5oiQ77ya5oiQ5YqfICR7cy5lbnJpY2hlZH0gLyDmnKrljLnphY0gJHtzLm5vdEZvdW5kfSAvIOWksei0pSAke3MuZmFpbGVkfe+8jOWFsSAke3MudG90YWx9IOadoWAsXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgZHVyYXRpb246IDVcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSlcclxuICAgICAgICAgICAgICAgICAgICAgICAgcmVmcmVzaCgpXHJcbiAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgKVxyXG4gICAgICAgICAgICAgICAgICBdXHJcbiAgICAgICAgICAgICAgICB9IGNhdGNoIChlcnI6IGFueSkge1xyXG4gICAgICAgICAgICAgICAgICBtZXNzYWdlLmVycm9yKGVycj8ubWVzc2FnZSB8fCAn6Kem5Y+RIFRNREIg5Yy56YWN5aSx6LSlJylcclxuICAgICAgICAgICAgICAgICAgdG1kYkVucmljaEFjdGl2ZSA9IGZhbHNlXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgfX1cclxuICAgICAgICAgICAgPlxyXG4gICAgICAgICAgICAgIOW8gOWni+WMuemFjVxyXG4gICAgICAgICAgICA8L0J1dHRvbj5cclxuICAgICAgICAgICAgPEJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBtb2RhbD8uY2xvc2U/LigpfT7lj5bmtog8L0J1dHRvbj5cclxuICAgICAgICAgIDwvPlxyXG4gICAgICAgIClcclxuICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBoYW5kbGVFbnJpY2hTZWxlY3RlZCA9ICgpID0+IHtcclxuICAgICAgY29uc3QgaWRzID0gc2VsZWN0ZWRSb3dLZXlzLnZhbHVlXHJcbiAgICAgIGlmICghaWRzLmxlbmd0aCkgcmV0dXJuXHJcbiAgICAgIGlmIChpZHMubGVuZ3RoID4gMTAwKSB7XHJcbiAgICAgICAgbWVzc2FnZS53YXJuaW5nKGDljZXmrKHmnIDlpJrljLnphY0gMTAwIOadoe+8jOW9k+WJjeW3sumAiSAke2lkcy5sZW5ndGh9IOadoe+8jOivt+WHj+WwkemAieS4reaVsOmHj2ApXHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICAgIH1cclxuICAgICAgaGFuZGxlQmF0Y2hUbWRiRW5yaWNoKGlkcylcclxuICAgIH1cclxuXHJcbiAgICAvLyB0b29sYmFyIOeUqOWHveaVsOW8j+aPkuanve+8iOa4suafk+aXtuaJjeaxguWAvO+8jOmAieS4reiuoeaVsOmajyByZWYg5ZON5bqU5pu05paw77yJ77ybXHJcbiAgICAvLyByb3dTZWxlY3Rpb24g5Lyg5pmu6YCa5a+56LGh77yMc2VsZWN0ZWRSb3dLZXlzIOW8leeUqOWklumDqCByZWbvvIhhbnRkLXZ1ZSDlhoXpg6jlhbzlrrkgUmVmIOivu+WPlu+8iVxyXG4gICAgY29uc3QgcmVuZGVyVG9vbGJhciA9ICgpID0+IChcclxuICAgICAgPGRpdiBjbGFzcz1cImFkbWluLXNoYXJlLWJhdGNoLWJhclwiPlxyXG4gICAgICAgIDxCdXR0b24gb25DbGljaz17aGFuZGxlQmF0Y2hMaW5rQ2hlY2t9PuaJuemHj+ajgOa1i+mTvuaOpTwvQnV0dG9uPlxyXG4gICAgICAgIHtzZWxlY3RlZFJvd0tleXMudmFsdWUubGVuZ3RoID4gMCAmJiAoXHJcbiAgICAgICAgICA8c3BhbiBjbGFzcz1cImFkbWluLXNoYXJlLWJhdGNoLWJhcl9fc2VsZWN0aW9uXCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiYWRtaW4tc2hhcmUtYmF0Y2gtYmFyX19jb3VudFwiPuW3sumAiSB7c2VsZWN0ZWRSb3dLZXlzLnZhbHVlLmxlbmd0aH0g5p2hPC9zcGFuPlxyXG4gICAgICAgICAgICA8QnV0dG9uIHR5cGU9XCJwcmltYXJ5XCIgZGlzYWJsZWQ9e2xpbmtDaGVja0FjdGl2ZX0gb25DbGljaz17aGFuZGxlQ2hlY2tTZWxlY3RlZH0+XHJcbiAgICAgICAgICAgICAg5qOA5rWL6ZO+5o6lXHJcbiAgICAgICAgICAgIDwvQnV0dG9uPlxyXG4gICAgICAgICAgICA8QnV0dG9uIHR5cGU9XCJwcmltYXJ5XCIgZ2hvc3QgZGlzYWJsZWQ9e3RtZGJFbnJpY2hBY3RpdmV9IG9uQ2xpY2s9e2hhbmRsZUVucmljaFNlbGVjdGVkfT5cclxuICAgICAgICAgICAgICDljLnphY0gVE1EQlxyXG4gICAgICAgICAgICA8L0J1dHRvbj5cclxuICAgICAgICAgICAgPEJ1dHRvbiB0eXBlPVwidGV4dFwiIG9uQ2xpY2s9e2NsZWFyU2VsZWN0aW9ufT5cclxuICAgICAgICAgICAgICDlj5bmtojpgInmi6lcclxuICAgICAgICAgICAgPC9CdXR0b24+XHJcbiAgICAgICAgICA8L3NwYW4+XHJcbiAgICAgICAgKX1cclxuICAgICAgPC9kaXY+XHJcbiAgICApXHJcblxyXG5cclxuICAgIC8vIHRvb2xiYXIg55So5riy5p+T5Ye95pWw5o+S5qe977yI5q+P5qyh5riy5p+T5rGC5YC8IOKGkiDpgInkuK3orqHmlbAv5oyJ6ZKu56aB55So5oCB6ZqPIHJlZiDlk43lupTmm7TmlrDvvInvvJtcclxuICAgIC8vIHVzZVNlYXJjaFRhYmxlIOWPquaKiuesrOS6jOWPgiBzbG90cyDpgI/kvKDnu5kgU2VhcmNoVGFibGXvvIxfVGFibGUg5Ye95pWw57uE5Lu25LiN5ZCDIHYtc2xvdHNcclxuICAgIGNvbnN0IHsgVGFibGUsIHJlZnJlc2ggfSA9IHVzZVNlYXJjaFRhYmxlKHtcclxuICAgICAga2V5OiAnYWRtaW4tc2hhcmUtbGlzdCcsXHJcbiAgICAgIHRpdGxlOiAn5YiG5Lqr566h55CGJyxcclxuICAgICAgY2xhc3NOYW1lOiAnYWRtaW4tc2hhcmUtbGlzdCcsXHJcbiAgICAgIHJlcXVlc3RVUkw6ICcvYXBpL2FkbWluL3NoYXJlL2xpc3QnLFxyXG4gICAgICByb3dTZWxlY3Rpb24sXHJcbiAgICAgIGZpbHRlcjoge1xyXG4gICAgICAgIGxpc3Q6IFtcclxuICAgICAgICAgIHsga2V5OiAna2V5d29yZCcsIGxhYmVsOiAn5qCH6aKYJywgdHlwZTogJ2lucHV0JywgZml4ZWQ6IHRydWUsIGZsZXg6IDQsIG1pbldpZHRoOiAyMjAgfSxcclxuICAgICAgICAgIHtcclxuICAgICAgICAgICAga2V5OiAncGxhdGZvcm0nLFxyXG4gICAgICAgICAgICBsYWJlbDogJ+W5s+WPsCcsXHJcbiAgICAgICAgICAgIHR5cGU6ICdzZWxlY3QnLFxyXG4gICAgICAgICAgICBhdXRvU2VhcmNoT25DaGFuZ2U6IHRydWUsXHJcbiAgICAgICAgICAgIGZpeGVkOiB0cnVlLFxyXG4gICAgICAgICAgICBmbGV4OiAyLFxyXG4gICAgICAgICAgICBtaW5XaWR0aDogMTUwLFxyXG4gICAgICAgICAgICBjb25maWc6IHtcclxuICAgICAgICAgICAgICBvcHRpb25zOiBbXHJcbiAgICAgICAgICAgICAgICB7IHZhbHVlOiAnQUxJWVVOJywgbGFiZWw6ICfpmL/ph4zkupHnm5gnIH0sXHJcbiAgICAgICAgICAgICAgICB7IHZhbHVlOiAnUVVBUksnLCBsYWJlbDogJ+WkuOWFiycgfSxcclxuICAgICAgICAgICAgICAgIHsgdmFsdWU6ICdCQUlEVScsIGxhYmVsOiAn55m+5bqm572R55uYJyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogJ1hVTkxFSScsIGxhYmVsOiAn6L+F6Zu3JyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogJ09USEVSJywgbGFiZWw6ICflhbbku5YnIH1cclxuICAgICAgICAgICAgICBdXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgICB7XHJcbiAgICAgICAgICAgIGtleTogJ3N0YXR1cycsXHJcbiAgICAgICAgICAgIGxhYmVsOiAn54q25oCBJyxcclxuICAgICAgICAgICAgdHlwZTogJ3NlbGVjdCcsXHJcbiAgICAgICAgICAgIGF1dG9TZWFyY2hPbkNoYW5nZTogdHJ1ZSxcclxuICAgICAgICAgICAgZml4ZWQ6IHRydWUsXHJcbiAgICAgICAgICAgIGZsZXg6IDIsXHJcbiAgICAgICAgICAgIG1pbldpZHRoOiAxNTAsXHJcbiAgICAgICAgICAgIGNvbmZpZzoge1xyXG4gICAgICAgICAgICAgIG9wdGlvbnM6IFtcclxuICAgICAgICAgICAgICAgIHsgdmFsdWU6IFNIQVJFX1NUQVRVUy5PTkxJTkUsIGxhYmVsOiAn5LiK5p62JyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogU0hBUkVfU1RBVFVTLk9GRkxJTkUsIGxhYmVsOiAn5bey5LiL5p62JyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogU0hBUkVfU1RBVFVTLkRFTEVURUQsIGxhYmVsOiAn5bey5Yig6ZmkJyB9XHJcbiAgICAgICAgICAgICAgXVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAge1xyXG4gICAgICAgICAgICBrZXk6ICdsaW5rU3RhdHVzJyxcclxuICAgICAgICAgICAgbGFiZWw6ICfpk77mjqXnirbmgIEnLFxyXG4gICAgICAgICAgICB0eXBlOiAnc2VsZWN0JyxcclxuICAgICAgICAgICAgYXV0b1NlYXJjaE9uQ2hhbmdlOiB0cnVlLFxyXG4gICAgICAgICAgICBmaXhlZDogdHJ1ZSxcclxuICAgICAgICAgICAgZmxleDogMixcclxuICAgICAgICAgICAgbWluV2lkdGg6IDE1MCxcclxuICAgICAgICAgICAgY29uZmlnOiB7XHJcbiAgICAgICAgICAgICAgb3B0aW9uczogW1xyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogTElOS19TVEFUVVMuVU5DSEVDS0VELCBsYWJlbDogJ+acquajgOa1iycgfSxcclxuICAgICAgICAgICAgICAgIHsgdmFsdWU6IExJTktfU1RBVFVTLlZBTElELCBsYWJlbDogJ+acieaViCcgfSxcclxuICAgICAgICAgICAgICAgIHsgdmFsdWU6IExJTktfU1RBVFVTLklOVkFMSUQsIGxhYmVsOiAn5aSx5pWIJyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogTElOS19TVEFUVVMuRVJST1IsIGxhYmVsOiAn5byC5bi4JyB9XHJcbiAgICAgICAgICAgICAgXVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAge1xyXG4gICAgICAgICAgICBrZXk6ICdzb3VyY2VUeXBlJyxcclxuICAgICAgICAgICAgbGFiZWw6ICfmnaXmupDnsbvlnosnLFxyXG4gICAgICAgICAgICB0eXBlOiAnc2VsZWN0JyxcclxuICAgICAgICAgICAgYXV0b1NlYXJjaE9uQ2hhbmdlOiB0cnVlLFxyXG4gICAgICAgICAgICBmaXhlZDogdHJ1ZSxcclxuICAgICAgICAgICAgZmxleDogMixcclxuICAgICAgICAgICAgbWluV2lkdGg6IDE1MCxcclxuICAgICAgICAgICAgY29uZmlnOiB7XHJcbiAgICAgICAgICAgICAgb3B0aW9uczogW1xyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogJ2FsbCcsIGxhYmVsOiAn5YWo6YOoJyB9LFxyXG4gICAgICAgICAgICAgICAgeyB2YWx1ZTogU0hBUkVfU09VUkNFX1RZUEUuTUFOVUFMLCBsYWJlbDogJ+aJi+WKqOWPkeW4gycgfSxcclxuICAgICAgICAgICAgICAgIHsgdmFsdWU6IFNIQVJFX1NPVVJDRV9UWVBFLkNSQVdMLCBsYWJlbDogJ+e9keebmOeIrOWPlicgfVxyXG4gICAgICAgICAgICAgIF1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgfVxyXG4gICAgICAgIF1cclxuICAgICAgfSxcclxuICAgICAgb25JbnRlcmNlcHRSZXF1ZXN0OiAocGFyYW1zKSA9PiAoe1xyXG4gICAgICAgIGN1cnJlbnQ6IHBhcmFtcy5jdXJyZW50LFxyXG4gICAgICAgIHNpemU6IHBhcmFtcy5zaXplLFxyXG4gICAgICAgIGtleXdvcmQ6IHBhcmFtcy5rZXl3b3JkLFxyXG4gICAgICAgIHBsYXRmb3JtOiBwYXJhbXMucGxhdGZvcm0gfHwgdW5kZWZpbmVkLFxyXG4gICAgICAgIHN0YXR1czogcGFyYW1zLnN0YXR1cyAhPT0gdW5kZWZpbmVkICYmIHBhcmFtcy5zdGF0dXMgIT09IG51bGwgJiYgcGFyYW1zLnN0YXR1cyAhPT0gJydcclxuICAgICAgICAgID8gTnVtYmVyKHBhcmFtcy5zdGF0dXMpXHJcbiAgICAgICAgICA6IHVuZGVmaW5lZCxcclxuICAgICAgICBsaW5rU3RhdHVzOiBwYXJhbXMubGlua1N0YXR1cyAhPT0gdW5kZWZpbmVkICYmIHBhcmFtcy5saW5rU3RhdHVzICE9PSBudWxsICYmIHBhcmFtcy5saW5rU3RhdHVzICE9PSAnJ1xyXG4gICAgICAgICAgPyBOdW1iZXIocGFyYW1zLmxpbmtTdGF0dXMpXHJcbiAgICAgICAgICA6IHVuZGVmaW5lZCxcclxuICAgICAgICBzb3VyY2VUeXBlOiBwYXJhbXMuc291cmNlVHlwZSB8fCB1bmRlZmluZWRcclxuICAgICAgfSksXHJcbiAgICAgIHRhYmxlOiB7XHJcbiAgICAgICAgY29sdW1uczogW1xyXG4gICAgICAgICAgeyBkYXRhSW5kZXg6ICd0aXRsZScsIHRpdGxlOiAn5qCH6aKYJywgbWluV2lkdGg6IDIwMCB9LFxyXG4gICAgICAgICAge1xyXG4gICAgICAgICAgICBkYXRhSW5kZXg6ICdwbGF0Zm9ybScsXHJcbiAgICAgICAgICAgIHRpdGxlOiAn5bmz5Y+wJyxcclxuICAgICAgICAgICAgd2lkdGg6IDEwMCxcclxuICAgICAgICAgICAgY3VzdG9tUmVuZGVyOiAoeyB0ZXh0IH06IGFueSkgPT4gKFxyXG4gICAgICAgICAgICAgIDxUYWcgY29sb3I9XCJibHVlXCI+e1BMQVRGT1JNX0xBQkVMU1t0ZXh0IGFzIHN0cmluZ10gfHwgdGV4dCB8fCAnLSd9PC9UYWc+XHJcbiAgICAgICAgICAgIClcclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgICB7XHJcbiAgICAgICAgICAgIGRhdGFJbmRleDogJ2NhdGVnb3J5SWQnLFxyXG4gICAgICAgICAgICB0aXRsZTogJ+WIhuexuycsXHJcbiAgICAgICAgICAgIHdpZHRoOiAxMDAsXHJcbiAgICAgICAgICAgIGN1c3RvbVJlbmRlcjogKHsgdGV4dCB9OiBhbnkpID0+IHN0b3JlLmNhdGVnb3JpZXMuZmluZCgoYzogYW55KSA9PiBjLmlkID09PSB0ZXh0KT8ubmFtZSB8fCAnLSdcclxuICAgICAgICAgIH0sXHJcbiAgICAgICAgICB7XHJcbiAgICAgICAgICAgIGRhdGFJbmRleDogJ3NvdXJjZVR5cGUnLFxyXG4gICAgICAgICAgICB0aXRsZTogJ+adpea6kCcsXHJcbiAgICAgICAgICAgIHdpZHRoOiA4MCxcclxuICAgICAgICAgICAgY3VzdG9tUmVuZGVyOiAoeyB0ZXh0IH06IGFueSkgPT4ge1xyXG4gICAgICAgICAgICAgIGNvbnN0IGNvbmYgPSBTT1VSQ0VfVFlQRV9UQUdfTEFCRUxbdGV4dF0gfHwgeyBsYWJlbDogdGV4dCB8fCAnLScsIGNvbG9yOiAnZGVmYXVsdCcgfVxyXG4gICAgICAgICAgICAgIHJldHVybiA8VGFnIGNvbG9yPXtjb25mLmNvbG9yfT57Y29uZi5sYWJlbH08L1RhZz5cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgfSxcclxuICAgICAgICAgIHsgZGF0YUluZGV4OiAndmlld0NvdW50JywgdGl0bGU6ICfmtY/op4gnLCB3aWR0aDogODAgfSxcclxuICAgICAgICAgIHtcclxuICAgICAgICAgICAgZGF0YUluZGV4OiAnc3RhdHVzJyxcclxuICAgICAgICAgICAgdGl0bGU6ICfnirbmgIEnLFxyXG4gICAgICAgICAgICB3aWR0aDogMTAwLFxyXG4gICAgICAgICAgICBjdXN0b21SZW5kZXI6ICh7IHRleHQgfTogYW55KSA9PiB7XHJcbiAgICAgICAgICAgICAgY29uc3QgY29uZiA9IFNIQVJFX1NUQVRVU19UQUdfTEFCRUxbdGV4dCBhcyBudW1iZXJdXHJcbiAgICAgICAgICAgICAgcmV0dXJuIGNvbmYgPyA8VGFnIGNvbG9yPXtjb25mLmNvbG9yfT57Y29uZi5sYWJlbH08L1RhZz4gOiAnLSdcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgfSxcclxuICAgICAgICAgIHtcclxuICAgICAgICAgICAgZGF0YUluZGV4OiAnbGlua1N0YXR1cycsXHJcbiAgICAgICAgICAgIHRpdGxlOiAn6ZO+5o6l54q25oCBJyxcclxuICAgICAgICAgICAgd2lkdGg6IDEwMCxcclxuICAgICAgICAgICAgY3VzdG9tUmVuZGVyOiAoeyB0ZXh0IH06IGFueSkgPT4ge1xyXG4gICAgICAgICAgICAgIGNvbnN0IGNvbmYgPSBMSU5LX1NUQVRVU19UQUdfTEFCRUxbdGV4dCBhcyBudW1iZXJdXHJcbiAgICAgICAgICAgICAgcmV0dXJuIGNvbmYgPyA8VGFnIGNvbG9yPXtjb25mLmNvbG9yfT57Y29uZi5sYWJlbH08L1RhZz4gOiAnLSdcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgfSxcclxuICAgICAgICAgIHtcclxuICAgICAgICAgICAgZGF0YUluZGV4OiAnY3JlYXRlZEF0JyxcclxuICAgICAgICAgICAgdGl0bGU6ICflj5HluIPml7bpl7QnLFxyXG4gICAgICAgICAgICB3aWR0aDogMTYwLFxyXG4gICAgICAgICAgICBjdXN0b21SZW5kZXI6ICh7IHRleHQgfTogYW55KSA9PiBuZXcgRGF0ZSh0ZXh0KS50b0xvY2FsZVN0cmluZygpXHJcbiAgICAgICAgICB9LFxyXG4gICAgICAgICAge1xyXG4gICAgICAgICAgICBkYXRhSW5kZXg6ICdhY3Rpb25zJyxcclxuICAgICAgICAgICAgdGl0bGU6ICfmk43kvZwnLFxyXG4gICAgICAgICAgICB3aWR0aDogMjYwLFxyXG4gICAgICAgICAgICBmaXhlZDogJ3JpZ2h0JyxcclxuICAgICAgICAgICAgY3VzdG9tUmVuZGVyOiAoeyByZWNvcmQgfTogYW55KSA9PlxyXG4gICAgICAgICAgICAgIHVzZVRhYmxlQWN0aW9uKHtcclxuICAgICAgICAgICAgICAgIGxpc3Q6IFtcclxuICAgICAgICAgICAgICAgICAgeyB0aXRsZTogJ+ivpuaDhScsIHR5cGU6ICdkZWZhdWx0Jywgb25DbGljazogKCkgPT4gaGFuZGxlVmlld0RldGFpbChyZWNvcmQpIH0sXHJcbiAgICAgICAgICAgICAgICAgIHsgdGl0bGU6ICfmo4DmtYsnLCB0eXBlOiAncHJpbWFyeScsIG9uQ2xpY2s6ICgpID0+IGhhbmRsZUxpbmtDaGVjayhyZWNvcmQpIH0sXHJcbiAgICAgICAgICAgICAgICAgIC4uLihyZWNvcmQuc3RhdHVzID09PSBTSEFSRV9TVEFUVVMuT05MSU5FXHJcbiAgICAgICAgICAgICAgICAgICAgPyBbeyB0aXRsZTogJ+S4i+aeticsIHR5cGU6ICdkYW5nZXInLCBvbkNsaWNrOiAoKSA9PiBoYW5kbGVSZW1vdmUocmVjb3JkKSB9XVxyXG4gICAgICAgICAgICAgICAgICAgIDogcmVjb3JkLnN0YXR1cyA9PT0gU0hBUkVfU1RBVFVTLk9GRkxJTkVcclxuICAgICAgICAgICAgICAgICAgICAgID8gW3sgdGl0bGU6ICfmgaLlpI0nLCB0eXBlOiAnZGVmYXVsdCcsIG9uQ2xpY2s6ICgpID0+IGhhbmRsZVJlc3RvcmUocmVjb3JkKSB9XVxyXG4gICAgICAgICAgICAgICAgICAgICAgOiBbXSlcclxuICAgICAgICAgICAgICAgIF1cclxuICAgICAgICAgICAgICB9KVxyXG4gICAgICAgICAgfVxyXG4gICAgICAgIF1cclxuICAgICAgfVxyXG4gICAgfSBhcyBhbnkpXHJcblxyXG4gICAgLy8g6aKE5Yqg6L295YiG57G755So5LqO5YiX5riy5p+TXHJcbiAgICBzdG9yZS5mZXRjaENhdGVnb3JpZXMoKVxyXG5cclxuXHJcbiAgfVxyXG59KVxyXG4iXSwibWFwcGluZ3MiOiJBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQSxTQUFTQSxlQUFlLEVBQVlDLGVBQWUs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