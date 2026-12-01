<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $orders = DB::table('orders')->get(['id', 'user_id', 'date']);
        $orderLines = DB::table('order_products')
            ->join('orders', 'orders.id', '=', 'order_products.order_id')
            ->join('products', 'products.id', '=', 'order_products.product_id')
            ->select('orders.date', 'orders.user_id', 'products.id as product_id', 'products.name as product', 'products.price', 'order_products.quantity')
            ->get();
        $reviews = DB::table('reviews')
            ->join('products', 'products.id', '=', 'reviews.product_id')
            ->select('reviews.rating', 'reviews.created_at', 'products.name as product')
            ->get();

        $monthlyOrders = $this->groupByMonth($orders, 'date');
        $monthlyRevenue = $this->groupByMonth($orderLines, 'date', fn ($row) => (float) $row->price * (int) $row->quantity);
        $monthlyUnits = $this->groupByMonth($orderLines, 'date', fn ($row) => (int) $row->quantity);
        $weekdayOrders = $orders->groupBy(fn ($row) => Carbon::parse($row->date)->dayOfWeekIso)
            ->map(fn ($rows, $day) => ['label' => Carbon::now()->startOfWeek()->addDays($day - 1)->format('D'), 'value' => $rows->count()])
            ->sortKeys()->values();

        $productsByUnits = $orderLines->groupBy('product')
            ->map(fn ($rows, $name) => ['label' => $name, 'value' => $rows->sum('quantity')])
            ->sortByDesc('value')->take(8)->values();
        $productsByRevenue = $orderLines->groupBy('product')
            ->map(fn ($rows, $name) => ['label' => $name, 'value' => round($rows->sum(fn ($row) => (float) $row->price * (int) $row->quantity), 2)])
            ->sortByDesc('value')->take(8)->values();
        $categoryProducts = DB::table('categories')->leftJoin('products', 'products.category_id', '=', 'categories.id')
            ->select('categories.name as label')->selectRaw('COUNT(products.id) as value')->groupBy('categories.id', 'categories.name')->orderByDesc('value')->get();
        $categoryPrices = DB::table('categories')->leftJoin('products', 'products.category_id', '=', 'categories.id')
            ->select('categories.name as label')->selectRaw('ROUND(COALESCE(AVG(products.price), 0), 2) as value')->groupBy('categories.id', 'categories.name')->orderByDesc('value')->get();

        $ratingMix = $reviews->groupBy('rating')->map(fn ($rows, $rating) => ['label' => $rating . ' star' . ((int) $rating === 1 ? '' : 's'), 'value' => $rows->count()])->sortKeysDesc()->values();
        $reviewsByMonth = $this->groupByMonth($reviews, 'created_at');
        $productRatings = $reviews->groupBy('product')
            ->map(fn ($rows, $name) => ['label' => $name, 'value' => round($rows->avg('rating'), 2)])
            ->sortByDesc('value')->take(8)->values();
        $newUsers = $this->groupByMonth(DB::table('users')->get(['created_at']), 'created_at');
        $customerOrders = $orders->groupBy('user_id')->map(fn ($rows) => $rows->count())
            ->sortDesc()->take(8)->values()->map(fn ($count, $index) => ['label' => 'Customer ' . ($index + 1), 'value' => $count]);
        $cityAddresses = DB::table('addresses')->select('city as label')->selectRaw('COUNT(*) as value')
            ->groupBy('city')->orderByDesc('value')->limit(8)->get();
        $postsByMonth = $this->groupByMonth(DB::table('posts')->get(['created_at']), 'created_at');

        return response()->json([
            'summary' => [
                'orders' => $orders->count(),
                'revenue' => round($orderLines->sum(fn ($row) => (float) $row->price * (int) $row->quantity), 2),
                'products' => DB::table('products')->count(),
                'reviews' => $reviews->count(),
                'customers' => DB::table('users')->count(),
            ],
            'charts' => [
                'ordersByMonth' => $monthlyOrders,
                'revenueByMonth' => $monthlyRevenue,
                'unitsByMonth' => $monthlyUnits,
                'ordersByWeekday' => $weekdayOrders,
                'productsByUnits' => $productsByUnits,
                'productsByRevenue' => $productsByRevenue,
                'categoryProducts' => $categoryProducts,
                'categoryPrices' => $categoryPrices,
                'ratingMix' => $ratingMix,
                'reviewsByMonth' => $reviewsByMonth,
                'productRatings' => $productRatings,
                'newUsers' => $newUsers,
                'customerOrders' => $customerOrders,
                'cityAddresses' => $cityAddresses,
                'postsByMonth' => $postsByMonth,
            ],
        ]);
    }

    private function groupByMonth($rows, string $dateColumn, ?callable $value = null)
    {
        return $rows->groupBy(fn ($row) => Carbon::parse($row->{$dateColumn})->format('Y-m'))
            ->sortKeys()->map(fn ($items, $month) => [
                'label' => Carbon::createFromFormat('Y-m', $month)->format('M y'),
                'value' => $value ? $items->sum($value) : $items->count(),
            ])->values();
    }
}
