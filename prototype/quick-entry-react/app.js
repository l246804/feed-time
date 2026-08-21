/* PROTOTYPE — throwaway React interaction study for issue #16. */
(function () {
  "use strict";

  var h = React.createElement;
  var Fragment = React.Fragment;
  var useMemo = React.useMemo;
  var useState = React.useState;

  var CONFIG = {
    defaults: {
      formulaMl: 120,
      waterMl: 60,
      breastMin: 15,
      temperature: 36.8,
      mlStep: 5,
      groupWindowMinutes: 5,
    },
    amounts: ["少", "中", "多"],
    shapes: ["稀", "糊", "成形"],
    colors: ["黄", "棕", "绿"],
    quickNotes: ["补记", "吐奶", "夜醒", "需要观察"],
  };

  var ACTIONS = [
    { type: "feed", icon: "🍼", label: "喂养", hint: "可混合多个成分" },
    { type: "diaper", icon: "🚼", label: "尿布", hint: "小便 / 大便" },
    { type: "temperature", icon: "🌡️", label: "体温", hint: "精确到 0.1°C" },
    { type: "special_event", icon: "✦", label: "特殊事件", hint: "用备注记录" },
  ];

  var SEED_RECORDS = [
    {
      id: "r-feed",
      day: "2026-08-21",
      time: "09:10",
      type: "feed",
      caregiver: "妈妈",
      status: "active",
      version: 2,
      data: {
        breastMin: 10,
        bottleMl: 0,
        formulaMl: 120,
        waterMl: 0,
        solidCount: 0,
        note: "早晨第一顿",
      },
      revisions: [
        {
          version: 1,
          day: "2026-08-21",
          time: "08:55",
          changedAt: "08:55",
          data: {
            breastMin: 0,
            bottleMl: 0,
            formulaMl: 100,
            waterMl: 0,
            solidCount: 0,
            note: "",
          },
        },
        {
          version: 2,
          day: "2026-08-21",
          time: "09:10",
          changedAt: "09:10",
          data: {
            breastMin: 10,
            bottleMl: 0,
            formulaMl: 120,
            waterMl: 0,
            solidCount: 0,
            note: "早晨第一顿",
          },
        },
      ],
    },
    {
      id: "r-temp",
      day: "2026-08-21",
      time: "09:13",
      type: "temperature",
      caregiver: "爸爸",
      status: "active",
      version: 1,
      data: { celsius: 36.8, note: "" },
      revisions: [
        {
          version: 1,
          day: "2026-08-21",
          time: "09:13",
          changedAt: "09:13",
          data: { celsius: 36.8, note: "" },
        },
      ],
    },
    {
      id: "r-diaper",
      day: "2026-08-21",
      time: "11:40",
      type: "diaper",
      caregiver: "妈妈",
      status: "voided",
      version: 1,
      data: {
        kind: "mixed",
        urineAmount: "中",
        stoolAmount: "少",
        stoolShape: "糊",
        stoolColor: "黄",
        note: "误点，实际是上一片",
      },
      revisions: [
        {
          version: 1,
          day: "2026-08-21",
          time: "11:40",
          changedAt: "11:40",
          data: {
            kind: "mixed",
            urineAmount: "中",
            stoolAmount: "少",
            stoolShape: "糊",
            stoolColor: "黄",
            note: "误点，实际是上一片",
          },
        },
      ],
    },
    {
      id: "r-special",
      day: "2026-08-21",
      time: "14:05",
      type: "special_event",
      caregiver: "爸爸",
      status: "active",
      version: 1,
      data: { note: "第一次尝试趴睡，情绪稳定" },
      revisions: [
        {
          version: 1,
          day: "2026-08-21",
          time: "14:05",
          changedAt: "14:05",
          data: { note: "第一次尝试趴睡，情绪稳定" },
        },
      ],
    },
    {
      id: "r-yesterday-feed",
      day: "2026-08-20",
      time: "22:45",
      type: "feed",
      caregiver: "妈妈",
      status: "active",
      version: 1,
      data: {
        breastMin: 0,
        bottleMl: 0,
        formulaMl: 90,
        waterMl: 0,
        solidCount: 0,
        note: "睡前奶",
      },
      revisions: [
        {
          version: 1,
          day: "2026-08-20",
          time: "22:45",
          changedAt: "22:45",
          data: {
            breastMin: 0,
            bottleMl: 0,
            formulaMl: 90,
            waterMl: 0,
            solidCount: 0,
            note: "睡前奶",
          },
        },
      ],
    },
    {
      id: "r-before-temp",
      day: "2026-08-19",
      time: "08:20",
      type: "temperature",
      caregiver: "爸爸",
      status: "active",
      version: 1,
      data: { celsius: 36.7, note: "起床后" },
      revisions: [
        {
          version: 1,
          day: "2026-08-19",
          time: "08:20",
          changedAt: "08:20",
          data: { celsius: 36.7, note: "起床后" },
        },
      ],
    },
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pad(number) {
    return String(number).padStart(2, "0");
  }

  function currentTime() {
    var date = new Date();
    return pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function currentDay() {
    var date = new Date();
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function timeMinutes(value) {
    var parts = String(value || "00:00")
      .split(":")
      .map(Number);
    return parts[0] * 60 + parts[1];
  }

  function typeLabel(type) {
    return (
      {
        feed: "喂养记录",
        diaper: "尿布记录",
        temperature: "体温记录",
        special_event: "特殊事件记录",
      }[type] || "记录"
    );
  }

  function typeIcon(type) {
    return (
      {
        feed: "🍼",
        diaper: "🚼",
        temperature: "🌡️",
        special_event: "✦",
      }[type] || "•"
    );
  }

  function summaryFor(type, data) {
    if (type === "feed") {
      var feedParts = [];
      if (Number(data.breastMin) > 0) feedParts.push("亲喂 " + data.breastMin + " 分钟");
      if (Number(data.bottleMl) > 0) feedParts.push("瓶喂母乳 " + data.bottleMl + " ml");
      if (Number(data.formulaMl) > 0) feedParts.push("奶粉 " + data.formulaMl + " ml");
      if (Number(data.waterMl) > 0) feedParts.push("喝水 " + data.waterMl + " ml");
      if (Number(data.solidCount) > 0) feedParts.push("辅食 " + data.solidCount + " 次");
      return feedParts.join(" + ") || "未填写喂养成分";
    }
    if (type === "diaper") {
      if (data.kind === "pee") return "小便 · " + (data.urineAmount || "未选择");
      if (data.kind === "stool") {
        return (
          "大便 · " +
          (data.stoolAmount || "未选择") +
          " · " +
          (data.stoolShape || "未选择") +
          " · " +
          (data.stoolColor || "未选择")
        );
      }
      return (
        "混合尿布 · 小便 " +
        (data.urineAmount || "未选择") +
        " · 大便 " +
        (data.stoolAmount || "未选择") +
        " · " +
        (data.stoolShape || "未选择") +
        " · " +
        (data.stoolColor || "未选择")
      );
    }
    if (type === "temperature") return "体温 " + (data.celsius || "—") + " °C";
    return data.note || "特殊事件（未填写备注）";
  }

  function noteFor(data) {
    var note = String(data && data.note ? data.note : "").trim();
    return note;
  }

  function makeDraft(type, source) {
    if (source) {
      return {
        type: source.type,
        day: source.day,
        time: source.time,
        data: clone(source.data),
      };
    }
    var data = { note: "" };
    if (type === "feed") {
      data = {
        breastMin: 0,
        bottleMl: 0,
        formulaMl: CONFIG.defaults.formulaMl,
        waterMl: 0,
        solidCount: 0,
        note: "",
      };
    }
    if (type === "diaper") {
      data = {
        kind: "mixed",
        urineAmount: "中",
        stoolAmount: "中",
        stoolShape: "糊",
        stoolColor: "黄",
        note: "",
      };
    }
    if (type === "temperature") data = { celsius: CONFIG.defaults.temperature, note: "" };
    if (type === "special_event") data = { note: "" };
    return { type: type, day: currentDay(), time: currentTime(), data: data };
  }

  function validateDraft(draft) {
    var data = draft.data;
    if (draft.type === "feed") {
      if (
        Number(data.breastMin) <= 0 &&
        Number(data.bottleMl) <= 0 &&
        Number(data.formulaMl) <= 0 &&
        Number(data.waterMl) <= 0 &&
        Number(data.solidCount) <= 0
      ) {
        return "至少选择一个喂养成分";
      }
    }
    if (draft.type === "diaper") {
      if (data.kind !== "stool" && !data.urineAmount) return "请选择小便量";
      if (data.kind !== "pee" && !data.stoolAmount) return "请选择大便量";
    }
    if (draft.type === "temperature") {
      if (
        !Number.isFinite(Number(data.celsius)) ||
        Number(data.celsius) < 30 ||
        Number(data.celsius) > 45
      ) {
        return "请输入 30–45°C 之间的体温";
      }
    }
    if (draft.type === "special_event" && !String(data.note || "").trim()) {
      return "特殊事件需要填写备注";
    }
    return "";
  }

  function snapshotFor(draft, version) {
    return {
      version: version,
      day: draft.day,
      time: draft.time,
      changedAt: currentTime(),
      data: clone(draft.data),
    };
  }

  function dateObject(day) {
    var parts = String(day).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function dateHeading(day) {
    var date = dateObject(day);
    var today = dateObject(currentDay());
    var difference = Math.round((today.getTime() - date.getTime()) / 86400000);
    return {
      date: date.getFullYear() + "年" + (date.getMonth() + 1) + "月" + date.getDate() + "日",
      relative: difference === 0 ? "今天" : difference === 1 ? "昨天" : "",
    };
  }

  function groupRecords(records) {
    var byDay = {};
    records.forEach(function (record) {
      if (!byDay[record.day]) byDay[record.day] = [];
      byDay[record.day].push(record);
    });

    return Object.keys(byDay)
      .sort(function (left, right) {
        return dateObject(right).getTime() - dateObject(left).getTime();
      })
      .map(function (day) {
        var sorted = byDay[day].slice().sort(function (left, right) {
          return timeMinutes(left.time) - timeMinutes(right.time);
        });
        var groups = [];
        sorted.forEach(function (record) {
          var last = groups[groups.length - 1];
          var first = last && last.records[0];
          if (
            first &&
            timeMinutes(record.time) - timeMinutes(first.time) <= CONFIG.defaults.groupWindowMinutes
          ) {
            last.records.push(record);
          } else {
            groups.push({ records: [record] });
          }
        });
        return {
          day: day,
          groups: groups.reverse().map(function (group) {
            return {
              records: group.records.slice().reverse(),
              startTime: group.records[0].time,
              endTime: group.records[group.records.length - 1].time,
            };
          }),
        };
      });
  }

  function el(type, props) {
    var children = Array.prototype.slice.call(arguments, 2);
    return h.apply(null, [type, props].concat(children));
  }

  function Header(props) {
    return el(
      "header",
      { className: "topbar" },
      el(
        "div",
        { className: "brand" },
        el("span", { className: "brand-mark" }, "◒"),
        el("span", null, "喂养时光"),
      ),
      el(
        "div",
        { className: "topbar-actions" },
        el(
          "label",
          { className: "baby-picker" },
          el("span", { className: "sr-only" }, "当前宝宝"),
          el(
            "select",
            {
              value: "豆豆",
              onChange: function () {
                props.onNotice("原型暂只展示一个宝宝，正式实现由家庭上下文提供");
              },
            },
            el("option", { value: "豆豆" }, "豆豆"),
          ),
        ),
        el(
          "button",
          {
            className: "text-button",
            onClick: function () {
              props.onNotice("统计页不在本次快速记录原型范围内");
            },
          },
          "统计",
        ),
        el(
          "button",
          {
            className: "text-button",
            onClick: function () {
              props.onNotice("护理字典由服务端配置提供");
            },
          },
          "设置",
        ),
      ),
    );
  }

  function Notice(props) {
    if (!props.message) return null;
    return el(
      "div",
      { className: "notice", role: "status" },
      el("span", null, props.message),
      el(
        "button",
        { className: "notice-close", onClick: props.onClose, "aria-label": "关闭提示" },
        "×",
      ),
    );
  }

  function ActionButton(props) {
    return el(
      "button",
      {
        className: "action-button " + (props.compact ? "compact" : ""),
        onClick: props.onClick,
      },
      el("span", { className: "action-icon", "aria-hidden": "true" }, props.action.icon),
      el(
        "span",
        { className: "action-copy" },
        el("strong", null, props.action.label),
        el("small", null, props.action.hint),
      ),
    );
  }

  function ActionGrid(props) {
    return el(
      "div",
      { className: "action-grid" },
      ACTIONS.map(function (action) {
        return el(ActionButton, {
          key: action.type,
          action: action,
          onClick: function () {
            props.onOpen(action.type);
          },
        });
      }),
    );
  }

  function ChoiceRow(props) {
    return el(
      "div",
      { className: "choice-row" },
      props.options.map(function (option) {
        var active = props.value === option;
        var label = props.labels && props.labels[option] ? props.labels[option] : option;
        return el(
          "button",
          {
            key: option,
            className: "choice " + (active ? "selected" : ""),
            onClick: function () {
              props.onChange(option);
            },
          },
          label,
        );
      }),
    );
  }

  function NumberField(props) {
    return el(
      "label",
      { className: "field number-field" },
      props.label ? el("span", { className: "field-label" }, props.label) : null,
      el(
        "div",
        { className: "number-control" },
        el(
          "button",
          {
            onClick: function () {
              props.onChange(
                Math.max(props.min || 0, Number(props.value || 0) - (props.step || 1)),
              );
            },
            "aria-label": "减少",
          },
          "−",
        ),
        el("input", {
          type: "number",
          min: props.min,
          max: props.max,
          step: props.step,
          value: props.value,
          onChange: function (event) {
            props.onChange(event.target.value);
          },
        }),
        el("span", { className: "unit" }, props.unit),
        el(
          "button",
          {
            onClick: function () {
              props.onChange(Number(props.value || 0) + (props.step || 1));
            },
            "aria-label": "增加",
          },
          "+",
        ),
      ),
    );
  }

  function FeedFields(props) {
    var fields = [
      {
        key: "breastMin",
        label: "母乳亲喂",
        unit: "分钟",
        step: 5,
        defaultValue: CONFIG.defaults.breastMin,
      },
      {
        key: "bottleMl",
        label: "瓶喂母乳",
        unit: "ml",
        step: CONFIG.defaults.mlStep,
        defaultValue: 60,
      },
      {
        key: "formulaMl",
        label: "奶粉",
        unit: "ml",
        step: CONFIG.defaults.mlStep,
        defaultValue: CONFIG.defaults.formulaMl,
      },
      {
        key: "waterMl",
        label: "喝水",
        unit: "ml",
        step: CONFIG.defaults.mlStep,
        defaultValue: CONFIG.defaults.waterMl,
      },
      { key: "solidCount", label: "辅食", unit: "次", step: 1, defaultValue: 1 },
    ];
    return el(
      "div",
      { className: "field-stack" },
      el("p", { className: "section-hint" }, "可多选成分"),
      fields.map(function (field) {
        var enabled = Number(props.data[field.key]) > 0;
        return el(
          "div",
          { className: "component-field " + (enabled ? "enabled" : ""), key: field.key },
          el(
            "button",
            {
              className: "component-toggle",
              onClick: function () {
                props.onChange(field.key, enabled ? 0 : field.defaultValue);
              },
              "aria-pressed": enabled,
            },
            el("span", { className: "checkmark" }, enabled ? "✓" : ""),
            field.label,
          ),
          enabled
            ? el(NumberField, {
                label: "",
                value: props.data[field.key],
                min: 0,
                step: field.step,
                unit: field.unit,
                onChange: function (value) {
                  props.onChange(field.key, value);
                },
              })
            : el("span", { className: "default-label" }, "点击加入"),
        );
      }),
    );
  }

  function DiaperFields(props) {
    return el(
      "div",
      { className: "field-stack" },
      el(
        "label",
        { className: "field" },
        el("span", { className: "field-label" }, "记录类型"),
        el(ChoiceRow, {
          value: props.data.kind,
          options: ["pee", "stool", "mixed"],
          labels: { pee: "小便", stool: "大便", mixed: "混合尿布" },
          onChange: props.onKindChange,
        }),
      ),
      props.data.kind !== "stool"
        ? el(
            "label",
            { className: "field" },
            el("span", { className: "field-label" }, "小便量"),
            el(ChoiceRow, {
              value: props.data.urineAmount,
              options: CONFIG.amounts,
              onChange: function (value) {
                props.onChange("urineAmount", value);
              },
            }),
          )
        : null,
      props.data.kind !== "pee"
        ? el(
            Fragment,
            null,
            el(
              "label",
              { className: "field" },
              el("span", { className: "field-label" }, "大便量"),
              el(ChoiceRow, {
                value: props.data.stoolAmount,
                options: CONFIG.amounts,
                onChange: function (value) {
                  props.onChange("stoolAmount", value);
                },
              }),
            ),
            el(
              "label",
              { className: "field" },
              el("span", { className: "field-label" }, "形状"),
              el(ChoiceRow, {
                value: props.data.stoolShape,
                options: CONFIG.shapes,
                onChange: function (value) {
                  props.onChange("stoolShape", value);
                },
              }),
            ),
            el(
              "label",
              { className: "field" },
              el("span", { className: "field-label" }, "颜色"),
              el(ChoiceRow, {
                value: props.data.stoolColor,
                options: CONFIG.colors,
                onChange: function (value) {
                  props.onChange("stoolColor", value);
                },
              }),
            ),
          )
        : null,
    );
  }

  function ComposerPanel(props) {
    var draft = props.composer.draft;
    var data = draft.data;
    var editing = Boolean(props.composer.editId);
    var typeOptions = [
      { type: "feed", label: "喂养" },
      { type: "diaper", label: "尿布" },
      { type: "temperature", label: "体温" },
      { type: "special_event", label: "特殊事件" },
    ];

    function updateData(key, value) {
      var nextData = Object.assign({}, data);
      nextData[key] = value;
      props.onChangeDraft(Object.assign({}, draft, { data: nextData }));
    }

    function updateTime(event) {
      props.onChangeDraft(Object.assign({}, draft, { time: event.target.value }));
    }

    return el(
      "section",
      { className: "composer-panel " + (props.inline ? "inline" : "") },
      el(
        "div",
        { className: "composer-header" },
        el(
          "div",
          null,
          el("p", { className: "eyebrow" }, editing ? "编辑记录" : "新增记录"),
          el("h2", null, typeIcon(draft.type) + " " + typeLabel(draft.type)),
        ),
        props.onClose && !props.inline
          ? el(
              "button",
              { className: "icon-button", onClick: props.onClose, "aria-label": "关闭" },
              "×",
            )
          : null,
      ),
      !editing
        ? el(
            "div",
            { className: "type-tabs" },
            typeOptions.map(function (option) {
              return el(
                "button",
                {
                  key: option.type,
                  className: draft.type === option.type ? "active" : "",
                  onClick: function () {
                    props.onChangeType(option.type);
                  },
                },
                option.label,
              );
            }),
          )
        : null,
      el(
        "label",
        { className: "field time-field" },
        el("span", { className: "field-label" }, "发生时间"),
        el("input", { type: "time", value: draft.time, onChange: updateTime }),
      ),
      draft.type === "feed" ? el(FeedFields, { data: data, onChange: updateData }) : null,
      draft.type === "diaper"
        ? el(DiaperFields, {
            data: data,
            onChange: updateData,
            onKindChange: function (value) {
              updateData("kind", value);
            },
          })
        : null,
      draft.type === "temperature"
        ? el(NumberField, {
            label: "体温",
            value: data.celsius,
            min: 30,
            max: 45,
            step: 0.1,
            unit: "°C",
            onChange: function (value) {
              updateData("celsius", value);
            },
          })
        : null,
      draft.type === "special_event"
        ? el(
            "label",
            { className: "field" },
            el("span", { className: "field-label" }, "事件备注（必填）"),
            el("textarea", {
              value: data.note || "",
              placeholder: "发生了什么？",
              rows: 3,
              onChange: function (event) {
                updateData("note", event.target.value);
              },
            }),
          )
        : null,
      draft.type !== "special_event"
        ? el(
            "label",
            { className: "field" },
            el("span", { className: "field-label" }, "备注（可选）"),
            el("textarea", {
              value: data.note || "",
              placeholder: "补充说明",
              rows: 2,
              onChange: function (event) {
                updateData("note", event.target.value);
              },
            }),
          )
        : null,
      el(
        "div",
        { className: "quick-notes" },
        CONFIG.quickNotes.map(function (note) {
          return el(
            "button",
            {
              key: note,
              className: data.note === note ? "quick-note selected" : "quick-note",
              onClick: function () {
                updateData("note", data.note === note ? "" : note);
              },
            },
            note,
          );
        }),
      ),
      props.composer.error
        ? el("p", { className: "form-error", role: "alert" }, props.composer.error)
        : null,
      el(
        "button",
        {
          className: "primary-button save-button",
          onClick: function () {
            props.onSave(draft);
          },
        },
        "保存",
      ),
    );
  }

  function Timeline(props) {
    var sections = groupRecords(props.records);
    return el(
      "section",
      { className: "timeline-section" },
      el(
        "div",
        { className: "section-heading" },
        el("div", null, el("h2", null, "记录")),
        el(
          "label",
          { className: "toggle-label" },
          el("input", {
            type: "checkbox",
            checked: props.showVoided,
            onChange: function (event) {
              props.onShowVoided(event.target.checked);
            },
          }),
          "显示作废",
        ),
      ),
      sections.length === 0
        ? el("div", { className: "empty-state" }, "没有符合当前筛选的记录")
        : sections.map(function (section) {
            var heading = dateHeading(section.day);
            return el(
              "section",
              { className: "date-section", key: section.day },
              el(
                "div",
                { className: "date-heading" },
                el("h3", null, heading.date),
                heading.relative ? el("span", { className: "date-tag" }, heading.relative) : null,
              ),
              section.groups.map(function (group, index) {
                var first = group.records[0];
                var grouped = group.records.length > 1;
                return el(
                  "div",
                  {
                    className: grouped ? "record-group" : "record-group single",
                    key: first.id + "-" + index,
                  },
                  grouped
                    ? el(
                        "div",
                        { className: "group-label" },
                        "记录组 · " + group.startTime + "—" + group.endTime,
                      )
                    : null,
                  group.records.map(function (record) {
                    var note = noteFor(record.data);
                    return el(
                      "button",
                      {
                        key: record.id,
                        className: "timeline-item " + (record.status === "voided" ? "voided" : ""),
                        onClick: function () {
                          props.onSelect(record.id);
                        },
                      },
                      el("span", { className: "timeline-icon" }, typeIcon(record.type)),
                      el(
                        "span",
                        { className: "timeline-main" },
                        el("strong", null, summaryFor(record.type, record.data)),
                        el("small", null, record.time + " · " + record.caregiver),
                        note ? el("span", { className: "timeline-note" }, "备注：" + note) : null,
                      ),
                      el(
                        "span",
                        { className: "timeline-meta" },
                        record.status === "voided" ? el("em", null, "已作废") : null,
                        el("span", null, "v" + record.version),
                      ),
                    );
                  }),
                );
              }),
            );
          }),
    );
  }

  function DetailDrawer(props) {
    var record = props.record;
    if (!record) return null;
    var selected = props.selectedRevision
      ? record.revisions.find(function (revision) {
          return revision.version === props.selectedRevision;
        })
      : null;
    var data = selected ? selected.data : record.data;
    var version = selected ? selected.version : record.version;
    var detailDay = selected ? selected.day : record.day;
    var detailTime = selected ? selected.time : record.time;
    var note = noteFor(data);
    return el(
      "div",
      { className: "modal-backdrop", onClick: props.onClose },
      el(
        "section",
        {
          className: "detail-drawer",
          onClick: function (event) {
            event.stopPropagation();
          },
        },
        el(
          "div",
          { className: "drawer-header" },
          el(
            "div",
            null,
            el("p", { className: "eyebrow" }, typeLabel(record.type)),
            el("h2", null, typeIcon(record.type) + " " + summaryFor(record.type, data)),
          ),
          el(
            "button",
            { className: "icon-button", onClick: props.onClose, "aria-label": "关闭详情" },
            "×",
          ),
        ),
        el(
          "div",
          { className: "detail-subtitle" },
          detailDay + " " + detailTime + " · " + record.caregiver,
          el(
            "span",
            { className: record.status === "voided" ? "status-badge voided" : "status-badge" },
            record.status === "voided" ? "已作废" : "有效",
          ),
        ),
        el(
          "div",
          { className: "detail-note" },
          el("span", { className: "detail-note-label" }, "备注"),
          el("p", { className: note ? "" : "muted-text" }, note || "无"),
        ),
        selected
          ? el("div", { className: "snapshot-callout" }, "历史版本 v" + version)
          : el("div", { className: "snapshot-callout muted" }, "当前版本 v" + version),
        el(
          "div",
          { className: "detail-actions" },
          record.status === "active"
            ? el(
                "button",
                {
                  className: "primary-button",
                  onClick: function () {
                    props.onEdit(record, selected);
                  },
                },
                "编辑",
              )
            : el(
                "button",
                {
                  className: "primary-button",
                  onClick: function () {
                    props.onToggleVoid(record.id);
                  },
                },
                "取消作废",
              ),
          record.status === "active"
            ? el(
                "button",
                {
                  className: "danger-button",
                  onClick: function () {
                    props.onToggleVoid(record.id);
                  },
                },
                "作废",
              )
            : null,
        ),
        el(
          "div",
          { className: "versions" },
          el("div", { className: "section-heading compact-heading" }, el("h3", null, "历史版本")),
          record.revisions
            .slice()
            .reverse()
            .map(function (revision) {
              return el(
                "button",
                {
                  key: revision.version,
                  className: "version-row " + (version === revision.version ? "selected" : ""),
                  onClick: function () {
                    props.onSelectRevision(revision.version);
                  },
                },
                el("strong", null, "v" + revision.version),
                el(
                  "span",
                  { className: "version-content" },
                  el(
                    "span",
                    { className: "version-summary" },
                    summaryFor(record.type, revision.data),
                  ),
                  noteFor(revision.data)
                    ? el("small", { className: "version-note" }, "备注：" + noteFor(revision.data))
                    : null,
                ),
                el("small", null, revision.time),
              );
            }),
        ),
      ),
    );
  }

  function StateInspector(props) {
    var state = {
      variant: props.variant,
      baby: "豆豆",
      visibleRecords: props.records.length,
      voidedVisible: props.showVoided,
      composer: props.composer ? (props.composer.editId ? "edit" : "create") : "closed",
      selected: props.selectedId || null,
    };
    return el(
      "details",
      { className: "state-inspector" },
      el("summary", null, "原型状态"),
      el("pre", null, JSON.stringify(state, null, 2)),
    );
  }

  function PrototypeSwitcher(props) {
    var variants = [
      { key: "A", label: "卡片 + 底单" },
      { key: "B", label: "时间线 + 快捷栏" },
      { key: "C", label: "固定记录台" },
    ];
    var index = variants.findIndex(function (item) {
      return item.key === props.variant;
    });
    function move(delta) {
      var next = variants[(index + delta + variants.length) % variants.length].key;
      var url = new URL(location.href);
      url.searchParams.set("variant", next);
      history.replaceState({}, "", url.toString());
      props.onChange(next);
    }
    return el(
      "nav",
      { className: "prototype-switcher", "aria-label": "原型变体切换" },
      el(
        "button",
        {
          onClick: function () {
            move(-1);
          },
          "aria-label": "上一个变体",
        },
        "←",
      ),
      el("span", null, props.variant + " · " + variants[index].label),
      el(
        "button",
        {
          onClick: function () {
            move(1);
          },
          "aria-label": "下一个变体",
        },
        "→",
      ),
    );
  }

  function VariantA(props) {
    return el(
      Fragment,
      null,
      el(
        "section",
        { className: "welcome-card" },
        el(
          "div",
          null,
          el("p", { className: "eyebrow" }, "当前宝宝"),
          el("h1", null, "豆豆的今天"),
        ),
        el("span", { className: "today-count" }, props.records.length + " 条可见记录"),
      ),
      el(
        "section",
        { className: "variant-section" },
        el(
          "div",
          { className: "section-heading" },
          el(
            "div",
            null,
            el("p", { className: "eyebrow" }, "快速记录"),
            el("h2", null, "点一下开始"),
          ),
          el("span", { className: "muted-text" }, "默认值已预填"),
        ),
        el(ActionGrid, { onOpen: props.onOpen }),
      ),
      el(Timeline, props.timelineProps),
    );
  }

  function VariantB(props) {
    return el(
      Fragment,
      null,
      el(Timeline, props.timelineProps),
      el(
        "nav",
        { className: "quick-dock" },
        ACTIONS.map(function (action) {
          return el(
            "button",
            {
              key: action.type,
              onClick: function () {
                props.onOpen(action.type);
              },
            },
            el("span", null, action.icon),
            el("small", null, action.label),
          );
        }),
      ),
    );
  }

  function VariantC(props) {
    var activeComposer = props.composer || { draft: makeDraft("feed"), error: "" };
    return el(
      "section",
      { className: "workspace-layout" },
      el(
        "aside",
        { className: "type-rail" },
        el("p", { className: "eyebrow" }, "新记录"),
        ACTIONS.map(function (action) {
          return el(
            "button",
            {
              key: action.type,
              className: activeComposer.draft.type === action.type ? "active" : "",
              onClick: function () {
                props.onOpen(action.type);
              },
            },
            el("span", null, action.icon),
            action.label,
          );
        }),
        el("div", { className: "rail-note" }, "适合连续补记，但页面信息更密集。"),
      ),
      el(ComposerPanel, {
        composer: activeComposer,
        inline: true,
        editVersion: props.editVersion,
        onChangeDraft: props.onChangeDraft,
        onChangeType: props.onChangeType,
        onSave: props.onSave,
      }),
      el(Timeline, props.timelineProps),
    );
  }

  function App() {
    var recordsState = useState(clone(SEED_RECORDS));
    var records = recordsState[0];
    var setRecords = recordsState[1];
    var composerState = useState(null);
    var composer = composerState[0];
    var setComposer = composerState[1];
    var editorReturnState = useState(null);
    var editorReturn = editorReturnState[0];
    var setEditorReturn = editorReturnState[1];
    var selectedState = useState(null);
    var selectedId = selectedState[0];
    var setSelectedId = selectedState[1];
    var revisionState = useState(null);
    var selectedRevision = revisionState[0];
    var setSelectedRevision = revisionState[1];
    var showVoidedState = useState(true);
    var showVoided = showVoidedState[0];
    var setShowVoided = showVoidedState[1];
    var noticeState = useState("");
    var notice = noticeState[0];
    var setNotice = noticeState[1];

    var selectedRecord = useMemo(
      function () {
        return (
          records.find(function (record) {
            return record.id === selectedId;
          }) || null
        );
      },
      [records, selectedId],
    );
    var visibleRecords = useMemo(
      function () {
        return records.filter(function (record) {
          return showVoided || record.status !== "voided";
        });
      },
      [records, showVoided],
    );

    function tell(message) {
      setNotice(message);
    }

    function openComposer(type, record, revision) {
      if (record && record.status === "voided") {
        tell("请先取消作废");
        return;
      }
      var source = revision
        ? { type: record.type, day: revision.day, time: revision.time, data: revision.data }
        : record;
      var draft = makeDraft(type, source);
      setEditorReturn(
        record ? { recordId: record.id, revision: revision ? revision.version : null } : null,
      );
      setComposer({ editId: record ? record.id : null, draft: draft, error: "" });
      setSelectedId(null);
      setSelectedRevision(null);
    }

    function closeComposer() {
      var returnTo = editorReturn;
      setComposer(null);
      setEditorReturn(null);
      if (returnTo) {
        setSelectedId(returnTo.recordId);
        setSelectedRevision(returnTo.revision);
      }
    }

    function changeType(type) {
      if (composer && composer.editId) return;
      setComposer({ editId: null, draft: makeDraft(type), error: "" });
    }

    function updateDraft(nextDraft) {
      setComposer(function (current) {
        return Object.assign({}, current || {}, { draft: nextDraft, error: "" });
      });
    }

    function saveDraft(draft) {
      var error = validateDraft(draft);
      if (error) {
        setComposer(function (current) {
          return Object.assign({}, current, { error: error });
        });
        return;
      }
      var editId = composer && composer.editId;
      if (editId) {
        var currentRecord = records.find(function (record) {
          return record.id === editId;
        });
        if (!currentRecord) return;
        var nextVersion = currentRecord.version + 1;
        var revision = snapshotFor(draft, nextVersion);
        setRecords(function (current) {
          return current.map(function (record) {
            return record.id === editId
              ? Object.assign({}, record, {
                  day: draft.day,
                  time: draft.time,
                  data: clone(draft.data),
                  version: nextVersion,
                  revisions: record.revisions.concat([revision]),
                })
              : record;
          });
        });
        tell("已保存 · v" + nextVersion);
        setComposer(null);
        setEditorReturn(null);
        setSelectedId(editId);
        setSelectedRevision(nextVersion);
      } else {
        var id = "prototype-" + Date.now();
        var revision = snapshotFor(draft, 1);
        setRecords(function (current) {
          return current.concat([
            {
              id: id,
              day: draft.day,
              time: draft.time,
              type: draft.type,
              caregiver: "我",
              status: "active",
              version: 1,
              data: clone(draft.data),
              revisions: [revision],
            },
          ]);
        });
        tell("已保存 · v1");
        setComposer(null);
        setEditorReturn(null);
      }
    }

    function toggleVoid(id) {
      var currentRecord = records.find(function (record) {
        return record.id === id;
      });
      var nextStatus = currentRecord && currentRecord.status === "voided" ? "active" : "voided";
      setRecords(function (current) {
        return current.map(function (record) {
          return record.id === id
            ? Object.assign({}, record, {
                status: record.status === "voided" ? "active" : "voided",
              })
            : record;
        });
      });
      setSelectedRevision(null);
      tell(nextStatus === "voided" ? "已作废" : "已取消作废");
    }

    function openDetail(id) {
      setSelectedId(id);
      setSelectedRevision(null);
    }

    var timelineProps = {
      records: visibleRecords,
      showVoided: showVoided,
      onShowVoided: function (value) {
        setShowVoided(value);
      },
      onSelect: openDetail,
    };
    var shared = {
      records: visibleRecords,
      onOpen: function (type) {
        openComposer(type);
      },
      timelineProps: timelineProps,
    };

    return el(
      "div",
      { className: "app" },
      el(Header, { onNotice: tell }),
      el(Notice, {
        message: notice,
        onClose: function () {
          setNotice("");
        },
      }),
      el("main", { className: "main-content" }, el(VariantB, shared)),
      composer
        ? el(
            "div",
            { className: "modal-backdrop", onClick: closeComposer },
            el(
              "div",
              {
                className: "composer-sheet",
                onClick: function (event) {
                  event.stopPropagation();
                },
              },
              el(ComposerPanel, {
                composer: composer,
                editVersion: composer.editId
                  ? (
                      records.find(function (record) {
                        return record.id === composer.editId;
                      }) || {}
                    ).version
                  : null,
                onChangeDraft: updateDraft,
                onChangeType: changeType,
                onSave: saveDraft,
                onClose: closeComposer,
              }),
            ),
          )
        : null,
      el(DetailDrawer, {
        record: selectedRecord,
        selectedRevision: selectedRevision,
        onClose: function () {
          setSelectedId(null);
          setSelectedRevision(null);
        },
        onSelectRevision: setSelectedRevision,
        onEdit: function (record, revision) {
          openComposer(record.type, record, revision);
        },
        onToggleVoid: toggleVoid,
      }),
    );
  }

  ReactDOM.createRoot(document.getElementById("root")).render(el(App));
})();
