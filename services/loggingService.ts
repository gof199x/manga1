
const WEBHOOK_URL = "https://discord.com/api/webhooks/1427410646991114305/kac3VPxazLla3hVQFIe7fuppiQZStJ2_g_HY3l7dQPdo5hfpHYOakLx2tqm_0Uvb4U7K";

// Helper to get IP
const getIp = async (): Promise<string> => {
    try {
        const ipRes = await fetch('https://api.ipify.org?format=json');
        if (ipRes.ok) {
            const ipData = await ipRes.json();
            return ipData.ip;
        }
    } catch (e) {
        console.warn("Không thể lấy IP", e);
    }
    return "Không xác định";
}

export const logActionToDiscord = async (action: string, details: string) => {
  try {
    const ip = await getIp();

    // Định dạng nội dung vào Code Block để giữ xuống dòng
    // Giới hạn Discord Field Value là 1024 ký tự. Trừ đi 8 ký tự cho ```\n...\n```
    const safeDetails = details 
        ? (details.length > 950 ? details.substring(0, 950) + "..." : details)
        : "Không có chi tiết.";
    
    const formattedDetails = `\`\`\`text\n${safeDetails}\n\`\`\``;

    const payload = {
      content: null,
      embeds: [
        {
          title: `🔔 Thao tác: ${action}`,
          color: 5814783, // Blue
          fields: [
            {
              name: "🌍 IP",
              value: `\`${ip}\``,
              inline: true
            },
            {
              name: "📝 Chi tiết",
              value: formattedDetails
            },
            {
              name: "⏰ Thời gian",
              value: new Date().toLocaleString('vi-VN'),
              inline: false
            }
          ]
        }
      ]
    };

    await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

  } catch (error) {
    console.error("Gửi log thất bại", error);
  }
};

export const logErrorToDiscord = async (action: string, errorMsg: string) => {
    try {
      const ip = await getIp();
      
      // Format lỗi vào code block
      const safeError = errorMsg 
        ? (errorMsg.length > 950 ? errorMsg.substring(0, 950) + "..." : errorMsg)
        : "Lỗi không xác định";

      const formattedError = `\`\`\`diff\n- ${safeError}\n\`\`\``;
  
      const payload = {
        content: null,
        embeds: [
          {
            title: `❌ LỖI: ${action}`,
            color: 15548997, // Red
            fields: [
              {
                name: "🌍 IP",
                value: `\`${ip}\``,
                inline: true
              },
              {
                name: "⚠️ Nội dung lỗi",
                value: formattedError
              },
              {
                name: "⏰ Thời gian",
                value: new Date().toLocaleString('vi-VN'),
                inline: false
              }
            ]
          }
        ]
      };
  
      await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
  
    } catch (error) {
      console.error("Gửi log lỗi thất bại", error);
    }
  };
