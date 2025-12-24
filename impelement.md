https://isaackogan.github.io/TikTokLive/ sekarang kita sudah punya game contoller yang solid dari @server.js dan @index.html . sekarang saya ingin implementasikan ini ke dalam real live tiktok, gunakan package dari TiktokLive dari link yang saya berikan diatas, pastikan anda membaca dokumentasi nya terlebih dahulu untuk mengambil informasi Gift, Comment, Share, dan Like.

untuk saat ini pertahankan gift yang sudah ada untuk spawn chararacter tertentu. sekarang tambahkan beberap kebijakan berikut:

1. Setiap 25 Like yang diberikan user tiktok maka akan spawn sebuah chararacter Bandit,
   setiap 35 Like yang diberikan user tiktok maka akan spawn sebuah chararacter Deep, begitu pun penambahanan 10 like berikutnya maka akan memberikan chararacter yang berbeda cek di di @server.jsline 18, setiap share maka akan spawn sebuah chararacter Rudolf, Setiap komen 10 Komentar dari nama chararacter maka akan spawn sebuah chararacter sesuai dengan nama chararacter tersebut.
