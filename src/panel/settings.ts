import { connect } from "@bakingcore/sdk";
import { mount } from "svelte";
import SettingsPage from "./SettingsPage.svelte";
import { History } from "./history.svelte.ts";
import { language } from "./language.ts";
import "./style.css";

document.documentElement.lang = language;
mount(SettingsPage, { target: document.body, props: { history: new History(await connect()) } });
