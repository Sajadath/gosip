export default function apiUrls(dbEnvironment: "db" | "local", pv?: boolean) {
  let getTextsUrl, saveTextUrl, deleteTextUrl, uploadFileUrl, downloadFileUrl;

  if (dbEnvironment === "db") {
    getTextsUrl = "/api/get-texts";
    saveTextUrl = "/api/save-text";
    deleteTextUrl = "/api/delete-text";
    uploadFileUrl = "/api/upload-file";
    downloadFileUrl = "/api/download-file";
  } else {
    getTextsUrl = `/api/local/get-texts${pv ? "?pv=true" : ""}`;
    saveTextUrl = `/api/local/save-text${pv ? "?pv=true" : ""}`;
    deleteTextUrl = `/api/local/delete-text${pv ? "?pv=true" : ""}`;
    uploadFileUrl = `/api/local/upload-file${pv ? "?pv=true" : ""}`;
    downloadFileUrl = `/api/local/download-file${pv ? "?pv=true" : ""}`;
  }

  return {
    getTextsUrl,
    saveTextUrl,
    deleteTextUrl,
    uploadFileUrl,
    downloadFileUrl,
  };
}
