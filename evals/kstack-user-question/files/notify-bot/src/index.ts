export default {
  async fetch(request: Request, env: { DISCORD_TOKEN: string; DISCORD_APPLICATION_ID: string }) {
    const body = await request.text();
    await fetch(`https://discord.com/api/v10/applications/${env.DISCORD_APPLICATION_ID}/commands`, {
      headers: { Authorization: `Bot ${env.DISCORD_TOKEN}` },
    });
    return new Response(body);
  },
};
