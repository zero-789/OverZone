#!/usr/bin/env bash

urls=(
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Erangel_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Miramar_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Vikendi_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Taego_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Deston_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Rondo_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Sanhok_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Karakin_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Paramo_Main_No_Text_High_Res.png"
  "https://github.com/pubg/api-assets/raw/refs/heads/master/Assets/Maps/Haven_Main_No_Text_High_Res.png"
)

i=1
for url in "${urls[@]}"; do
  filename=$(printf "map%02d.png" "$i")
  echo "Downloading $url → $filename ..."
  curl -L -o "$filename" "$url"
  ((i++))
done

echo "Done!"
