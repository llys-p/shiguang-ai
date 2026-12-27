import {
	createSSRApp
} from "vue";
import App from "./App.vue";
// #ifdef MP-WEIXIN
import { apiRoot } from './preview-request'
import { setCoverOrigin } from './recipe-photos'
setCoverOrigin(apiRoot.replace(/[/]api[/]?$/, ''))
// #endif
export function createApp() {
	const app = createSSRApp(App);
	return {
		app,
	};
}
