import { Client, Account } from "appwrite";

export function getAppwriteClient(){
    return new Client()
    .setEndpoint(process.env.BUN_PUBLIC_ENDPOINT!)
    .setProject(process.env.BUN_PUBLIC_PROJECT_ID!);
}