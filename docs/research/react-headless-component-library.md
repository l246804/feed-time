# React headless component library selection

**Wayfinder ticket:** 13 — 研究：React 无头组件库的选择
**Research snapshot:** 2026-08-21
**Scope:** React headless component libraries suitable for a future client-side SPA built with Vite+.

## Decision

Choose **Base UI (`@base-ui/react`)** for a future React implementation, subject to a small proof-of-concept against the exact Vite+ and React versions used at implementation time.

Base UI is the best overall fit for this project's criteria because its official documentation explicitly covers **Vite**, React 17+, WAI-ARIA behavior, touch-specific interaction, iOS/mobile keyboard concerns, controlled state, unstyled rendering, and TypeScript. Its package is also tree-shakable and currently exposes a relatively small direct runtime dependency set. The strongest alternative is React Aria Components when adaptive interaction and internationalized accessibility are weighted above dependency footprint; Radix is the strongest mature low-level alternative.

This is a **research recommendation, not an adoption**. The current repository is a Vue/Vite+ client SPA (`src/main.ts`, `vite.config.ts`), and this ticket does not change that application or add React dependencies. Vite+ documents React templates and standard Vite production builds, so the recommendation is for a future React client application rather than the current Vue codebase ([Vite+ framework support](https://viteplus.dev/guide/why), [Vite+ React template](https://viteplus.dev/guide/create), [Vite+ build](https://viteplus.dev/guide/build)).

## Evaluation method

The comparison uses only first-party material: each project’s official documentation, official GitHub repository/package manifest, and official release history. The source links are placed next to the claims they support.

“Dependency footprint” means the number and shape of direct runtime dependencies visible in the published/source package manifest; it is **not** an installed-size or bundle-size benchmark. “Vite+ compatibility” is marked as direct evidence only where the library explicitly names Vite. For the other libraries, compatibility is an inference from their React peer range and standard ESM/CJS export maps, against Vite+’s Vite-based build model; it should be verified in a spike before adoption.

The rating words below are comparative judgments from the cited evidence, not vendor claims:

- **Strong:** explicit, broad first-party evidence for the criterion.
- **Good:** the capability is documented, but narrower or more component-dependent.
- **Inference:** the packaging looks compatible, but the library does not explicitly document Vite+.
- **Evidence gap:** the reviewed first-party material did not establish the criterion; this does not mean the capability is absent.

## Comparison at a glance

| Library                   | Accessibility                                                                               | Touch/mobile behavior                                                                       | Controlled state                                                 | Styling freedom                                                       | TypeScript                                         | Vite+ client SPA                                                                  | Direct runtime footprint                                                                             | Maintenance signal                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Base UI**               | Strong; WAI-ARIA patterns, focus, keyboard and pointer behavior                             | **Strong; explicit** drawer swipes, touch-modal behavior, iOS and virtual-keyboard guidance | Strong; controlled and uncontrolled APIs with change callbacks   | Strong; unstyled, any styling system                                  | Strong; typed props, state, events and reasons     | **Strong; explicit Vite support** and React 17+                                   | Small-to-moderate; one tree-shakable package, 5 direct runtime dependencies in the reviewed manifest | Strong; current releases include accessibility and touch fixes                |
| **React Aria Components** | **Strongest breadth**; accessibility, adaptive interaction, i18n and assistive-tech testing | **Strongest breadth**; touch, keyboard, mouse, screen reader and mobile-ready guidance      | Strong; e.g. controlled `selectedKeys` and uncontrolled defaults | Strong; style-free render props, slots and state attributes           | Strong; typed React package and companion packages | Good by packaging inference; verify React peer/version and custom Vite conditions | Moderate-to-large; 7 direct runtime dependencies plus `react-aria`/`react-stately` graph             | Strong; Adobe’s repository has current React Aria releases                    |
| **Radix Primitives**      | Strong; WAI-ARIA APG, focus and keyboard behavior                                           | Good; documented per component, including pointer/touch controls                            | Strong; common controlled/uncontrolled patterns                  | **Strongest low-level freedom**; unstyled, `asChild`, data attributes | Strong; typed packages and props                   | Good by packaging inference; no explicit Vite claim found                         | Small per primitive, but the umbrella `radix-ui` package has many primitive dependencies             | Strong; recent releases include React 19, ARIA and tree-shaking fixes         |
| **Headless UI**           | Strong for its component set; renderless accessible behavior                                | Evidence gap in the reviewed docs; no comparable touch-specific guidance found              | Strong; controlled and default-value APIs                        | Strong; unstyled, Tailwind-oriented, `className`, `as` and state data | Good; published declarations and typed APIs        | Good by packaging inference; standard React package exports                       | Moderate; 5 direct runtime dependencies in the reviewed manifest                                     | Strong; Tailwind Labs release history is active and includes React 19 support |
| **Ark UI**                | Strong; accessibility-first state-machine components                                        | **Strong; explicit** drawer swipe and mobile interaction options                            | Strong; controlled state is central to the APIs                  | Strong; unstyled anatomy/state attributes and any CSS approach        | Strong; explicitly fully typed TypeScript          | Good by packaging inference; React package has export map and Vite build tooling  | **Large**; React package directly depends on many `@zag-js/*` packages                               | Strong; active Chakra UI-maintained releases and fixes                        |

## Evidence by library

### 1. Base UI — recommendation

**Accessibility.** Base UI says its components follow WAI-ARIA patterns, manage ARIA attributes and roles, keyboard navigation, focus management and pointer interactions, and are tested across platforms, browsers, screen readers and input types ([accessibility overview](https://base-ui.com/react/overview/accessibility)). This is a good match for a shared caregiver interface where keyboard, touch and assistive-technology behavior should come from the primitive rather than being rebuilt in application code. The application still owns visible labels, color contrast, content semantics and final visual focus treatment.

**Touch and mobile.** The evidence is unusually concrete. The [Drawer documentation](https://base-ui.com/react/components/drawer) documents swipe gestures, `swipeDirection`, and `VirtualKeyboardProvider` for focus and scrolling when a software keyboard is open. [Popover](https://base-ui.com/react/components/popover) documents modal behavior on touch devices, outside-tap versus page-scroll handling, and interaction types including mouse, touch, pen and keyboard. [Select](https://base-ui.com/react/components/select) documents touch-specific positioning. Base UI’s release notes also record recent fixes for iOS scrolling, touch outside-press dismissal, swipe-to-open and virtual-keyboard focus behavior ([release history](https://base-ui.com/react/overview/releases)).

**State model.** Base UI components are uncontrolled by default but expose controlled `open`/`value` state and `onOpenChange`/`onValueChange` callbacks; its customization handbook also documents controlled state and typed change reasons ([customization handbook](https://base-ui.com/react/handbook/customization)). This supports server-owned or URL-owned state without forcing every component to be controlled.

**Styling freedom.** Base UI supplies no CSS and documents compatibility with plain CSS, CSS Modules, CSS-in-JS and Tailwind. Components expose `className`/`style` functions, data attributes and CSS variables ([styling handbook](https://base-ui.com/react/handbook/styling)). That leaves the existing product visual language in application code.

**TypeScript.** Each component namespace exposes typed `Props` and `State`, and the handbook documents typed event details and change reasons ([TypeScript handbook](https://base-ui.com/react/handbook/typescript)).

**Vite+ compatibility.** This is the only candidate in the reviewed sources whose official overview explicitly names maintained Vite versions alongside React 17+ support ([Base UI overview](https://base-ui.com/react/overview/about)). The quick start uses the single `@base-ui/react` package and says the package is tree-shakable, so unused components need not enter the bundle ([quick start](https://base-ui.com/react/overview/quick-start)). This aligns directly with Vite+’s standard Vite build model.

**Footprint and maintenance.** The reviewed [official package manifest](https://raw.githubusercontent.com/mui/base-ui/master/packages/react/package.json) lists five direct runtime dependencies (`@babel/runtime`, `@base-ui/utils`, `@floating-ui/react-dom`, `@floating-ui/utils` and `use-sync-external-store`) and React/React DOM peer support for 17, 18 and 19. The official release history shows a stable v1 line and recent releases with accessibility, performance and mobile fixes, including v1.7.0 ([releases](https://base-ui.com/react/overview/releases)). The tradeoff is that Base UI is newer than Radix and Headless UI, so the project should pin a tested version and re-check release notes before implementation.

### 2. React Aria Components — strongest behavior/a11y runner-up

**Accessibility and adaptive interaction.** Adobe describes React Aria Components as style-free components with built-in accessibility, internationalization, adaptive interactions and support for mouse, touch, keyboard, screen readers and mobile layouts ([official overview](https://react-aria.adobe.com/)). The [usePress documentation](https://react-aria.adobe.com/usePress) explains normalization across mouse, touch, keyboard and screen readers. This is the broadest first-party evidence in the comparison for different input modalities and internationalized behavior.

**State, styling and TypeScript.** The selection documentation distinguishes controlled `selectedKeys` from `defaultSelectedKeys` and documents click, tap and keyboard selection ([selection](https://react-aria.adobe.com/selection)). The styling docs expose render props, slots, class names, style functions and state data attributes without prescribing CSS ([styling](https://react-aria.adobe.com/styling)). The official package publishes TypeScript declarations through its package exports ([package manifest](https://raw.githubusercontent.com/adobe/react-spectrum/main/packages/react-aria-components/package.json)).

**Vite+ compatibility and footprint.** The package manifest uses standard ESM/CJS exports, but its currently reviewed React peer range contains React 16.8, 17, 18 and React 19 release-candidate ranges rather than a stable `^19.0.0` range. It also has seven direct runtime dependencies, including `react-aria` and `react-stately`, before their transitive graphs are counted ([manifest](https://raw.githubusercontent.com/adobe/react-spectrum/main/packages/react-aria-components/package.json)). A normal Vite+ setup should be a reasonable inference, but Adobe has an official issue showing that customized Vite `resolve.conditions: ['source']` settings can resolve an unavailable `source` export and fail ([Vite source-condition issue](https://github.com/adobe/react-spectrum/issues/10397)). This is not a normal Vite+ failure report; it is a reason to keep the compatibility claim conditional.

**Maintenance.** The official monorepo and release page show active React Aria Components releases, including a June 2026 release with interaction and overlay fixes ([repository](https://github.com/adobe/react-spectrum), [releases](https://github.com/adobe/react-spectrum/releases)). React Aria Components would be my choice if accessibility breadth, internationalization and adaptive interaction outweighed the package graph and the extra Vite/React-version verification.

### 3. Radix Primitives — mature low-level alternative

**Accessibility and composition.** Radix documents WAI-ARIA Authoring Practices, focus management, keyboard navigation and assistive-technology testing ([accessibility overview](https://www.radix-ui.com/primitives/docs/overview/accessibility)). Its composition model provides `asChild` for replacing the rendered element, but the docs explicitly require custom components to spread props and forward refs; changing the element can make accessibility the application author’s responsibility ([composition guide](https://www.radix-ui.com/primitives/docs/guides/composition)).

**State, touch and styling.** Radix documents controlled and uncontrolled components and focus management in its getting-started material ([getting started](https://www.radix-ui.com/primitives/docs/overview/getting-started)). The Dialog API uses `open`/`onOpenChange`, while Slider documents controlled values and pointer events for mouse, touch and pen ([Dialog](https://www.radix-ui.com/primitives/docs/components/dialog), [Slider](https://www.radix-ui.com/primitives/docs/components/slider)). The library is unstyled and allows any styling approach, with data attributes such as `data-state` for state-driven CSS ([styling guide](https://www.radix-ui.com/primitives/docs/guides/styling)).

**Vite+ compatibility and footprint.** Radix does not explicitly name Vite in the reviewed docs. Its official package metadata does expose ESM/CJS/types, marks the package side-effect-free and supports React 16.8 through 19, which makes Vite+ compatibility a reasonable packaging inference rather than a verified claim ([official package manifest](https://raw.githubusercontent.com/radix-ui/primitives/main/packages/react/radix-ui/package.json)). The docs recommend per-primitive subpaths for tree shaking ([getting started](https://www.radix-ui.com/primitives/docs/overview/getting-started)); using one primitive at a time should be much smaller than depending on the umbrella `radix-ui` package, whose manifest lists many primitive dependencies.

**Maintenance.** Radix’s official release history is active and recently includes React 19 fixes, ARIA fixes, and tree-shaking improvements ([releases](https://www.radix-ui.com/primitives/docs/overview/releases)). It is the safest alternative if the team values a longer-established, very low-level API and is willing to assemble more application-level interaction behavior than Base UI or React Aria documents directly.

### 4. Headless UI — focused, mature option

**Accessibility, state and styling.** Headless UI describes itself as completely unstyled and fully accessible, with React and Vue implementations ([official home page](https://headlessui.com/)). Its Dialog is renderless, manages focus and inertness, supports Escape/Tab behavior, and exposes controlled `open`/`onClose` state ([Dialog](https://headlessui.com/react/dialog)). Its Combobox documents controlled `value`/`onChange`, uncontrolled `defaultValue`, keyboard behavior, virtual scrolling and state-driven `className`/data attributes ([Combobox](https://headlessui.com/react/combobox)). The official package publishes TypeScript declarations and React 18/19 peer support ([package manifest](https://raw.githubusercontent.com/tailwindlabs/headlessui/main/packages/@headlessui-react/package.json)).

**Touch/mobile.** The reviewed official Dialog and Combobox documentation describes keyboard, focus, pointer and portal behavior but does not provide the same explicit touch/mobile guidance found in Base UI, React Aria or Ark UI. I therefore mark this criterion as an **evidence gap**, not as a claim that Headless UI fails on touch. A mobile-heavy product should test menus, popovers, comboboxes and dialogs on iOS Safari and Android before choosing it.

**Vite+ compatibility, footprint and maintenance.** The manifest exposes standard module/type entry points, is side-effect-free and lists five direct runtime dependencies (`@floating-ui/react`, React Aria focus/interactions packages, TanStack virtual and `use-sync-external-store`), so Vite+ compatibility and footprint are favorable inferences ([manifest](https://raw.githubusercontent.com/tailwindlabs/headlessui/main/packages/@headlessui-react/package.json)). The official release page is active; v2.2.0 added React 19 support and the current v2.2 line has subsequent fixes ([release history](https://github.com/tailwindlabs/headlessui/releases)). The principal product tradeoff is that its API and examples are designed around Tailwind’s styling model, even though custom CSS is possible.

### 5. Ark UI — strongest state-machine/mobile alternative

**Accessibility, state and TypeScript.** Ark UI describes itself as unstyled and accessibility-first, built on Zag.js state machines, available across React, Solid, Vue and Svelte, and fully typed in TypeScript ([official repository](https://github.com/chakra-ui/ark), [getting started](https://ark-ui.com/docs/overview/getting-started)). Component APIs make controlled state explicit; for example, Dialog uses `open`/`onOpenChange`, and Slider uses `value`/`onValueChange` ([Dialog](https://ark-ui.com/docs/components/dialog), [Slider](https://ark-ui.com/docs/components/slider)). Styling is left open through anatomy parts and `data-scope`, `data-part` and `data-state` attributes ([styling guide](https://ark-ui.com/docs/guides/styling)).

**Touch/mobile.** Ark’s Drawer documents swipe direction, snap points, drag-on-scroll behavior and controlled state ([Drawer](https://ark-ui.com/docs/components/drawer)). This is strong evidence for mobile interaction, comparable to Base UI’s Drawer evidence.

**Vite+ compatibility and footprint.** Ark’s React package has an export map, side-effect-free packaging and Vite build tooling, so ordinary Vite+ compatibility is a reasonable inference. The reviewed [official manifest](https://raw.githubusercontent.com/chakra-ui/ark/main/packages/react/package.json) lists many direct `@zag-js/*` runtime dependencies, making its dependency footprint materially larger than Base UI, Radix per-primitive usage or Headless UI. This is the main reason it is not the recommendation for this project’s relatively focused client SPA.

**Maintenance.** Ark is actively maintained by the Chakra UI team; its official release history shows recent fixes including controlled Drawer swipe behavior and package declarations ([releases](https://github.com/chakra-ui/ark/releases), [React package changelog](https://github.com/chakra-ui/ark/blob/main/packages/react/CHANGELOG.md)). Choose it when framework parity or state-machine modeling is a first-order requirement and the larger graph is acceptable.

## Vite+ and repository implications

Vite+ documents React support and provides a React TypeScript template; its build command is the standard Vite production build ([why Vite+](https://viteplus.dev/guide/why), [create](https://viteplus.dev/guide/create), [build](https://viteplus.dev/guide/build)). That means the normal compatibility baseline is a React package with a valid React peer range and ordinary ESM/type exports. Base UI goes further by explicitly naming Vite support, so it has the lowest compatibility uncertainty in this comparison.

The current repository is not a React application: it mounts a Vue app from `src/main.ts` and configures the Vue plugin in `vite.config.ts`. No library should be added until the project has a deliberate React migration or a separate React surface. The next implementation step, if that decision is made later, should be a disposable React+Vite+ smoke test that exercises a Drawer, Popover, Select/Combobox and a controlled form state on iOS Safari, Android Chrome, keyboard navigation and a screen reader.

## Recommendation tradeoffs

Base UI wins because it is the only candidate with direct official Vite evidence and unusually specific first-party documentation for touch, iOS and software-keyboard behavior, while still providing the expected headless properties: accessible primitives, controlled state, no prescribed CSS and strong TypeScript. The package manifest also keeps the direct runtime graph comparatively small.

The choice is not unconditional:

1. **Prefer React Aria Components** if internationalization, adaptive behavior across modalities and the broadest accessibility system are more important than dependency footprint. Verify its React peer range and avoid unvalidated custom Vite `source` conditions.
2. **Prefer Radix** if maturity, independently consumable primitives and maximum low-level composition are more important. Use per-primitive imports and test mobile behaviors component by component.
3. **Prefer Headless UI** if the product is already Tailwind-centered and its component coverage is sufficient. Treat touch behavior as a test requirement because the reviewed docs provide less explicit mobile evidence.
4. **Prefer Ark UI** if cross-framework parity or Zag.js state machines justify a substantially larger dependency graph.

For the stated criteria and this repository’s future Vite+ client-SPA direction, record **Base UI** as the default choice and validate the exact version in a small prototype before any package or application change.

## Primary sources

All sources below are official documentation, repositories, manifests or release pages.

### Vite+

- [Why Vite+](https://viteplus.dev/guide/why)
- [Create a project](https://viteplus.dev/guide/create)
- [Build](https://viteplus.dev/guide/build)

### Base UI

- [About](https://base-ui.com/react/overview/about)
- [Accessibility](https://base-ui.com/react/overview/accessibility)
- [Quick start](https://base-ui.com/react/overview/quick-start)
- [Customization and controlled state](https://base-ui.com/react/handbook/customization)
- [Styling](https://base-ui.com/react/handbook/styling)
- [TypeScript](https://base-ui.com/react/handbook/typescript)
- [Drawer](https://base-ui.com/react/components/drawer)
- [Popover](https://base-ui.com/react/components/popover)
- [Select](https://base-ui.com/react/components/select)
- [Release history](https://base-ui.com/react/overview/releases)
- [Package manifest](https://raw.githubusercontent.com/mui/base-ui/master/packages/react/package.json)

### React Aria Components

- [Official overview](https://react-aria.adobe.com/)
- [usePress interaction](https://react-aria.adobe.com/usePress)
- [Selection state](https://react-aria.adobe.com/selection)
- [Styling](https://react-aria.adobe.com/styling)
- [Official repository](https://github.com/adobe/react-spectrum)
- [Release history](https://github.com/adobe/react-spectrum/releases)
- [Package manifest](https://raw.githubusercontent.com/adobe/react-spectrum/main/packages/react-aria-components/package.json)
- [Vite `source` condition issue](https://github.com/adobe/react-spectrum/issues/10397)

### Radix Primitives

- [Accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility)
- [Getting started](https://www.radix-ui.com/primitives/docs/overview/getting-started)
- [Composition](https://www.radix-ui.com/primitives/docs/guides/composition)
- [Styling](https://www.radix-ui.com/primitives/docs/guides/styling)
- [Dialog](https://www.radix-ui.com/primitives/docs/components/dialog)
- [Slider](https://www.radix-ui.com/primitives/docs/components/slider)
- [Release history](https://www.radix-ui.com/primitives/docs/overview/releases)
- [Package manifest](https://raw.githubusercontent.com/radix-ui/primitives/main/packages/react/radix-ui/package.json)

### Headless UI

- [Official overview](https://headlessui.com/)
- [Dialog](https://headlessui.com/react/dialog)
- [Combobox](https://headlessui.com/react/combobox)
- [Release history](https://github.com/tailwindlabs/headlessui/releases)
- [Package manifest](https://raw.githubusercontent.com/tailwindlabs/headlessui/main/packages/@headlessui-react/package.json)

### Ark UI

- [Official repository](https://github.com/chakra-ui/ark)
- [Getting started](https://ark-ui.com/docs/overview/getting-started)
- [Styling](https://ark-ui.com/docs/guides/styling)
- [Dialog](https://ark-ui.com/docs/components/dialog)
- [Slider](https://ark-ui.com/docs/components/slider)
- [Drawer](https://ark-ui.com/docs/components/drawer)
- [Release history](https://github.com/chakra-ui/ark/releases)
- [React package changelog](https://github.com/chakra-ui/ark/blob/main/packages/react/CHANGELOG.md)
- [Package manifest](https://raw.githubusercontent.com/chakra-ui/ark/main/packages/react/package.json)
