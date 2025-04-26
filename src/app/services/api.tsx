import { API_CONFIG } from "@/configs";
import axios from "axios";

const api = axios.create({
  baseURL: API_CONFIG.API_URL, //your api URL
});

export default api;
