namespace XTracker.Api.DTOs;

public sealed class HyderabadGoldRateDto
{
    public string UpdatedAt { get; set; } = string.Empty;
    public decimal Price18K { get; set; }
    public decimal Price22K { get; set; }
    public decimal Price24K { get; set; }
    public decimal PriceSilverPerGram { get; set; }
    public string RateSource { get; set; } = string.Empty;
    public bool IsBenchmarkReference { get; set; }
    public bool IsSpotReference { get; set; }
    public bool SilverIsSpotReference { get; set; }
    public bool HistoryIsSpotReference { get; set; }
    public List<HyderabadGoldRatePointDto> History { get; set; } = [];
}

public sealed class HyderabadGoldRatePointDto
{
    public string Date { get; set; } = string.Empty;
    public decimal Price24K { get; set; }
    public decimal? PriceSilverPerKg { get; set; }
}
